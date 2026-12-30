import { LoginForm } from "@/components/auth/login-form"
import { InstitutionField } from "./InstitutionField"
import { PortalHeader } from "./PortalHeader"
import { WrongPortalCallout } from "./WrongPortalCallout"

const typedEmail = () => document.querySelector<HTMLInputElement>('input[name="email"]')?.value ?? ""

export default function CampusLoginPage() {
  return (
    <>
      <PortalHeader product="CAMPUS_OS" />
      <WrongPortalCallout product="CAMPUS_OS" email={typedEmail} />
      <InstitutionField />
      <LoginForm portal="campus" />
    </>
  )
}
