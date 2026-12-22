import Link from "next/link";
import Dashboard from "@/components/icons/Dashboard";
import { useSelector } from "react-redux";
import User from "@/components/icons/User";

export default function Auth() {
  const signedIn = useSelector((state) => Boolean(state.auth.user?._id));

  return (
    <Link
      href={signedIn ? "/dashboard" : "/auth/signin"}
      aria-label={signedIn ? "داشبورد" : "ورود و ثبت‌نام"}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-secondary hover:bg-slate-100 transition-colors"
    >
      {signedIn ? <Dashboard className="h-6 w-6" /> : <User className="h-6 w-6" />}
    </Link>
  );
}
