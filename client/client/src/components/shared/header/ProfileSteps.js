import ProfilePicture from "./ProfilePicture";
import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { useProfileStepMutation } from "@/services/auth/authApi";
import ProfileSlide from "./ProfileSlide";

const digits = value => value.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) % 16));

function readProgress(key, field, initialName, currentPhoto) {
  let draft;
  try { draft = JSON.parse(localStorage.getItem(key)); } catch {}
  const name = typeof draft?.name === "string" && draft.name.trim() ? draft.name : initialName;
  const contact = field && draft?.field === field && typeof draft.contact === "string" ? draft.contact : "";
  const expires = contact && Number.isFinite(draft.expires) ? draft.expires : 0;
  const avatar = draft?.avatar ?? currentPhoto;
  const photoDone = draft?.photoDone || currentPhoto;
  return { name, contact, expires, avatar, photoDone, step: !name ? 0 : !photoDone ? 1 : contact || !field ? 3 : 2 };
}

export default function ProfileSteps({ user, initialName, back }) {
  const field = !user.phone ? "phone" : !user.email || user.email.endsWith(".invalid") ? "email" : null;
  const key = "profile-progress:" + user._id;
  const [progress, setProgress] = useState(() => readProgress(key, field, initialName, user.avatar?.url || ""));
  const [avatar, setAvatar] = useState(progress.avatar);
  const [name, setName] = useState(progress.name);
  const [contact, setContact] = useState(progress.contact);
  const [code, setCode] = useState("");
  const [step, setStep] = useState(progress.step);
  const [expired, setExpired] = useState(() => progress.expires <= Date.now());
  useEffect(() => {
    const remaining = progress.expires - Date.now();
    setExpired(remaining <= 0);
    if (remaining <= 0) return;
    const timer = setTimeout(() => setExpired(true), remaining);
    return () => clearTimeout(timer);
  }, [progress.expires]);
  function remember(values) {
    const next = { ...progress, field, name: name.trim(), ...values };
    setProgress(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  }
  const [save, { isLoading }] = useProfileStepMutation();
  const labels = ["نام و نام خانوادگی", "تصویر پروفایل", field ? (field === "phone" ? "شماره تلفن" : "ایمیل") : "اطلاعات تماس",
    field ? "کد تأیید" : "تأیید اطلاعات"];
  const address = field ? { [field]: contact.trim() } : {};
  function move(next) {
    if (next < 0) return back();
    setStep(next);
  }
  async function submit(event) {
    event.preventDefault();
    if (isLoading) return;
    if (!name.trim() || /^کاربر\s*تک(?:نو)?سرا$/.test(name.trim())) {
      return toast.error("نام و نام خانوادگی خود را وارد کنید.");
    }
    try {
      if (step === 0) {
        remember({});
        return move(1);
      }
      if (step === 1) {
        remember({ avatar, photoDone: true });
        return move(field ? 2 : 3);
      }
      if (field && (step === 2 || expired)) {
        if (progress.contact !== contact.trim() || expired) {
          const result = await save({ sendCode: true, ...address }).unwrap();
          remember({ contact: contact.trim(), expires: Date.now() + result.validForMs });
          setExpired(false);
        }
        setCode("");
        return move(3);
      }
      if (step < 3) return move(step + 1);
      await save({ name: name.trim(), ...address, code, ...(avatar !== (user.avatar?.url || "") ? { avatar } : {}) }).unwrap();
      try { localStorage.removeItem(key); } catch {}
      back();
    } catch (failure) {
      if (failure.data?.resend) {
        remember({ expires: 0 });
        setExpired(true);
      }
      toast.error(failure.data?.description || "درخواست انجام نشد. دوباره تلاش کنید.");
    }
  }
  return (
      <form onSubmit={submit} className="grid h-[84px] grid-rows-[4px_40px_32px] gap-1">
        <div role="progressbar" aria-label="تکمیل پروفایل" aria-valuemin={1}
          aria-valuemax={labels.length} aria-valuenow={step + 1}
          className="flex gap-1">
          {labels.map((label, index) => (
            <span key={label} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${index <= step ? "bg-orange-500" : "bg-gray-200"}`} />
          ))}
        </div>
        <ProfileSlide index={step}>
          <fieldset key={step} disabled={isLoading} className="min-w-0">
            <legend className="sr-only">{labels[step]}</legend>
            {step === 0 && <input autoFocus required placeholder={labels[0]} aria-label={labels[0]} autoComplete="name" maxLength={100}
              value={name} onChange={event => setName(event.target.value)} />}
            {step === 1 && <ProfilePicture user={user} value={avatar} onChange={setAvatar} />}
            {step === 2 && field && <input autoFocus required aria-label={labels[2]} dir="ltr"
              type={field === "phone" ? "tel" : "email"} autoComplete={field === "phone" ? "tel" : "email"}
              placeholder={field === "phone" ? labels[2] : "name@example.com"} value={contact}
              className={field === "phone" ? "placeholder:text-right" : ""}
              onChange={event => setContact(field === "phone" ? digits(event.target.value) : event.target.value)} />}
            {step === 3 && field && expired && <p className="truncate">ارسال مجدد کد به <bdi>{contact}</bdi></p>}
            {step === 3 && field && !expired && <>
              <input autoFocus required dir="ltr" aria-label={labels[3]} placeholder="کد تأیید ۶ رقمی" autoComplete="one-time-code" inputMode="numeric"
                maxLength={6} pattern="[0-9]{6}" className="text-center tracking-widest placeholder:tracking-normal" value={code}
                onChange={event => setCode(digits(event.target.value))} />
            </>}
            {!field && step > 1 && <p className="h-10 overflow-y-auto break-words">{step === 3 && name} <bdi>{user.email}</bdi> <bdi>{user.phone}</bdi></p>}
          </fieldset>
        </ProfileSlide>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <button type="button" disabled={isLoading} onClick={() => move(!field && step === 3 ? 1 : step - 1)} className="rounded-lg bg-gray-50 py-2 text-gray-500 hover:bg-gray-100">
            بازگشت
          </button>
          <button disabled={isLoading} className="rounded-lg bg-orange-50 px-2 py-2 text-orange-800 hover:bg-orange-100 disabled:opacity-50">
            {isLoading ? "لطفاً صبر کنید…" : step === 3 ? field && expired ? "ارسال مجدد کد" : "تأیید و ذخیره" : step === 2 && field && (expired || progress.contact !== contact.trim()) ? "ارسال کد" : "ادامه"}
          </button>
        </div>
      </form>
  );
}
