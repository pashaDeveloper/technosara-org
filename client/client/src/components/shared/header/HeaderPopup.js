import { useEffect } from "react";
import OutsideClick from "../OutsideClick";

export default function HeaderPopup({ trigger, close, children }) {
  useEffect(() => {
    function dismiss(event) {
      if (event.key === "Escape") {
        close();
        trigger.current?.focus();
      }
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [close, trigger]);

  return (
    <OutsideClick
      onOutsideClick={event => { if (!trigger.current?.contains(event.target)) close(); }}
      className="absolute top-full end-0 w-80 max-w-[calc(100vw-2rem)] max-h-[75dvh] h-96 overflow-y-auto bg-white border rounded p-4 flex flex-col gap-y-2.5"
    >
      {children}
    </OutsideClick>
  );
}
