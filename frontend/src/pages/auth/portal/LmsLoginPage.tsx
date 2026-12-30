import { LoginForm } from "@/components/auth/login-form"
import { PortalHeader } from "./PortalHeader"
import { WrongPortalCallout } from "./WrongPortalCallout"

const typedEmail = () => document.querySelector<HTMLInputElement>('input[name="email"]')?.value ?? ""

export default function LmsLoginPage() {
  return (
    <>
      <PortalHeader product="SASHALMS" />
      <WrongPortalCallout product="SASHALMS" email={typedEmail} />
      <LoginForm portal="lms" />
    </>
  )
}
