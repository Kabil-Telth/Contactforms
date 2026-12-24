import { redirect } from "next/navigation"

// Public signup no longer exists: managers create users. Old links just go to the login page.
export default function SignupPage() {
  redirect("/login")
}
