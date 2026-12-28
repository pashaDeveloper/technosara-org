"use client";

import { useState } from "react";
import styles from "./login.module.css";
import { useOtpAuthMutation } from "@/services/auth/authApi";

function digits(value) {
  return value.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) & 15));
}

export default function Signin() {
  const [dark, setDark] = useState(false);
  const [input, setInput] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [authenticate, { isLoading }] = useOtpAuthMutation();

  const email = input.includes("@");
  const destination = email ? input.trim().toLowerCase()
    : digits(input).replace(/[\s-]/g, "").replace(/^(\+98|0098)/, "0");

  async function submit(verify) {
    setError("");
    if (email ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destination) : !/^09[0-9]{9}$/.test(destination)) {
      return setError("ایمیل یا شماره تلفن معتبر وارد کنید.");
    }
    if (verify && !/^[0-9]{6}$/.test(code)) return setError("کد ۶ رقمی را وارد کنید.");
    try {
      const address = email ? { email: destination } : { phone: destination };
      const result = await authenticate(verify ? { ...address, code } : address).unwrap();
      if (verify) {
        localStorage.setItem("accessToken", result.accessToken);
        sessionStorage.setItem("openAccountPanel", "1");
        window.location.replace("/");
      } else {
        setCode("");
        setSent(true);
      }
    } catch (err) {
      setError(err.data?.description || "ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
    }
  }

  return (
    <main className={styles.page} data-dark={dark}>
      <div className={styles.sky} aria-hidden="true">
        <svg viewBox="0 24 150 28" preserveAspectRatio="none">
          <defs>
            <path id="login-wave" d="M-160 44c30 0 58-18 88-18s58 18 88 18 58-18 88-18 58 18 88 18v44h-352z" />
          </defs>
          {[0, 3, 5, 7].map(y => <use key={y} href="#login-wave" x="48" y={y} />)}
        </svg>
      </div>
      <form className={styles.card} onSubmit={event => { event.preventDefault(); submit(sent); }}>
        <button type="button" className={styles.theme} aria-label="حالت تاریک" aria-pressed={dark}
          onClick={() => setDark(!dark)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            {dark ? <><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></>
              : <path d="M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z"/>}
          </svg>
        </button>
        <h1 className={styles.title}>
          {sent ? "تأیید کد ورود" : <>
            <span aria-hidden="true">سلام</span>
            <span>ورود و ثبت‌نام</span>
          </>}
        </h1>
        {sent && <p className="text-sm">کد ارسال‌شده به <bdi dir="ltr" className="break-all">{destination}</bdi> را وارد کنید.</p>}
        <label className={styles.field}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            {sent ? <path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/> :
              <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>}
          </svg>
          <input key={String(sent)} dir="ltr" type="text" inputMode={sent ? "numeric" : "email"} autoCapitalize="none" spellCheck={false}
            autoComplete={sent ? "one-time-code" : "username"} required autoFocus
            aria-label={sent ? "کد تأیید" : "ایمیل یا شماره تلفن"}
            placeholder={sent ? "کد تأیید" : "ایمیل یا شماره تلفن"} disabled={isLoading}
            value={sent ? code : input}
            onChange={event => {
              if (sent) setCode(digits(event.target.value).trim());
              else setInput(event.target.value);
            }} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button disabled={isLoading} className={styles.submit}>
          {isLoading ? "لطفاً صبر کنید…" : sent ? "تأیید و ادامه" : "دریافت کد تأیید"}
        </button>
        {sent && <div className="flex justify-between text-sm">
          <button type="button" disabled={isLoading} onClick={() => { setSent(false); setError(""); }}>ویرایش</button>
          <button type="button" disabled={isLoading} onClick={() => submit(false)}>ارسال مجدد کد</button>
        </div>}
      </form>
    </main>
  );
}
