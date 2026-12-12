"""Brute-force protection for password login that only counts FAILURES.

The old guard lived in middleware and counted every request to /auth/login against the client
address, 5 per 5 minutes. That meant a successful login, the 2FA code prompt and even a mistyped
form used up the budget, so a computer lab or a campus behind one public address could log in
about five people per five minutes and everyone after that got "Too many login attempts" for a
login that was perfectly valid.

Now the handler asks this module before it checks a password and tells it how it went:

  * failures are counted per (address, account), so one student mistyping does not lock their
    classmates out, and a guess at one account does not slow down logins to another;
  * a second, much higher ceiling counts all failures from one address, so a single address
    cannot spray guesses across many accounts (the ceiling is generous because a lab behind one
    address makes plenty of honest typos);
  * a successful login clears that account's counter; the 2FA prompt counts as neither.

Counters live in Redis with a fixed window. If Redis is down the guard fails open, like the rest
of the rate limiting: a cache outage must not become a login outage.
"""
import hashlib
import logging
import time

import redis
from fastapi import HTTPException, status

from app.core.config import get_settings

settings = get_settings()
logger = logging.getLogger("security")

WINDOW_SECONDS = 300
BREAKER_SECONDS = 30

_client = None
_down_until = 0.0

# Increment and set the expiry only when the key is new, so the window cannot be extended by
# further failures (see the note in security_middleware on why that matters).
_INCR = """
local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return c
"""


def _redis():
    global _client
    if _client is None:
        _client = redis.from_url(
            settings.REDIS_URL, decode_responses=True,
            socket_connect_timeout=0.3, socket_timeout=0.5, retry_on_timeout=False,
        )
    return _client


def _available() -> bool:
    return time.time() >= _down_until


def _trip(exc) -> None:
    global _down_until
    if _available():
        logger.error("Redis unavailable for login throttling (%s); failing open for %ss", exc, BREAKER_SECONDS)
    _down_until = time.time() + BREAKER_SECONDS


def normalise_email(email: str) -> str:
    return (email or "").strip().lower()


def _keys(ip: str, email: str):
    who = hashlib.sha256(normalise_email(email).encode("utf-8")).hexdigest()[:24]  # no addresses in Redis keys
    return f"login_fail:acct:{ip}:{who}", f"login_fail:ip:{ip}"


def _limits():
    account = settings.RATE_LIMIT_LOGIN_ATTEMPTS
    return account, max(account, settings.RATE_LIMIT_LOGIN_IP_FAILURES)


def check(ip: str, email: str) -> None:
    """Refuse (429) when this address has failed too often, for this account or overall."""
    if not _available():
        return
    acct_key, ip_key = _keys(ip, email)
    try:
        client = _redis()
        account_limit, ip_limit = _limits()
        acct = int(client.get(acct_key) or 0)
        total = int(client.get(ip_key) or 0)
        if acct >= account_limit or total >= ip_limit:
            wait = max(client.ttl(acct_key if acct >= account_limit else ip_key), 1)
            logger.warning("Login throttled for %s (account failures %s, address failures %s)", ip, acct, total)
            minutes = max(1, -(-wait // 60))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed sign-in attempts. Please wait {minutes} minute{'s' if minutes != 1 else ''} and try again.",
                headers={"Retry-After": str(wait)},
            )
    except (redis.RedisError, OSError) as exc:
        _trip(exc)


def record_failure(ip: str, email: str) -> None:
    """Count one wrong password, unknown account or wrong 2FA code."""
    if not _available():
        return
    acct_key, ip_key = _keys(ip, email)
    try:
        client = _redis()
        script = client.register_script(_INCR)
        script(keys=[acct_key], args=[WINDOW_SECONDS])
        script(keys=[ip_key], args=[WINDOW_SECONDS])
    except (redis.RedisError, OSError) as exc:
        _trip(exc)


def clear(ip: str, email: str) -> None:
    """A good login forgets that account's earlier mistakes (the address-wide count is left to expire)."""
    if not _available():
        return
    try:
        _redis().delete(_keys(ip, email)[0])
    except (redis.RedisError, OSError) as exc:
        _trip(exc)
