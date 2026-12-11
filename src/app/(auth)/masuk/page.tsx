import { AuthForm } from "@/components/auth-form";
import { signIn } from "../actions";

export const metadata = { title: "Masuk" };

export default function Page() {
  return <AuthForm mode="signin" action={signIn} />;
}
