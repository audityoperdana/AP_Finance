import { AuthForm } from "@/components/auth-form";
import { signUp } from "../actions";

export const metadata = { title: "Daftar" };

export default function Page() {
  return <AuthForm mode="signup" action={signUp} />;
}
