import { RegisterPage } from "@/pages/auth/register"
import { PortalHeader } from "./PortalHeader"

export default function LmsSignupPage() {
  return (
    <>
      <PortalHeader product="SASHALMS" />
      <RegisterPage />
    </>
  )
}
