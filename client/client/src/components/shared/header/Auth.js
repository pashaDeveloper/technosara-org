"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AccountGuide from "./AccountGuide";
import HeaderPopup from "./HeaderPopup";
import User from "@/components/icons/User";
import Dashboard from "@/components/icons/Dashboard";
import { useSelector } from "react-redux";

export default function Auth() {
  const user = useSelector(state => state.auth.user);
  const button = useRef(null);
  const [open, setOpen] = useState(false);
  const trigger = "flex h-10 w-10 shrink-0 items-center justify-center rounded-secondary hover:bg-slate-100 transition-colors";

  useEffect(() => {
    if (user?._id && sessionStorage.getItem("openAccountPanel")) {
      sessionStorage.removeItem("openAccountPanel");
      setOpen(true);
    }
  }, [user?._id]);

  if (!user?._id) return (
    <Link href="/auth/signin" aria-label="ورود و ثبت‌نام" className={trigger}>
      <User className="h-6 w-6" />
    </Link>
  );

  const close = () => setOpen(false);
  return (
    <>
      <button className={trigger} aria-label="پنل کاربری" aria-expanded={open}
        ref={button} onClick={() => setOpen(!open)}>
        <Dashboard className="h-6 w-6" />
      </button>
      {open && <HeaderPopup trigger={button} close={close}>
        <AccountGuide user={user} close={close} />
      </HeaderPopup>}
    </>
  );
}
