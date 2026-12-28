import { useEffect, useState } from "react";

const colors = ["#ff854b", "#669afa", "#33c49a", "#a58bfa", "#f5719d", "#ffc53d"];

function robot(seed) {
  let value = 0;
  for (const char of seed) value = (Math.imul(value, 31) + char.charCodeAt(0)) >>> 0;
  const shell = colors[value % colors.length];
  const eyes = [
    '<circle cx="24" cy="33" r="3"/><circle cx="40" cy="33" r="3"/>',
    '<path d="M21 34q3-6 6 0m10 0q3-6 6 0" fill="none" stroke="white" stroke-width="3"/>',
    '<circle cx="24" cy="33" r="3"/><path d="M37 33h6" stroke="white" stroke-width="3"/>',
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="3 1 58 58" stroke-linecap="round">
    <g transform="rotate(${(value % 17) - 8} 32 32)">
      <path d="M32 20V9" stroke="#262842" stroke-width="3"/>
      <circle cx="32" cy="8" r="4" fill="${shell}"/>
      <rect x="5" y="28" width="54" height="14" rx="6" fill="#393959"/>
      <rect x="10" y="16" width="44" height="37" rx="${10 + value % 8}" fill="${shell}"/>
      <rect x="15" y="22" width="34" height="24" rx="10" fill="#22243d"/>
      <g fill="white">${eyes[(value >>> 8) % eyes.length]}</g>
      <path d="M29 39q3 3 6 0" fill="none" stroke="white" stroke-width="2"/>
      <path d="M18 21h7" stroke="white" opacity=".6" stroke-width="2"/>
    </g></svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

export default function Avatar({ user, size = 40 }) {
  const [guest, setGuest] = useState("guest");
  const [failed, setFailed] = useState(null);
  useEffect(() => {
    if (user?._id) return;
    const seed = sessionStorage.getItem("guestAvatar") || String(Math.random());
    sessionStorage.setItem("guestAvatar", seed);
    setGuest(seed);
  }, [user?._id]);
  const photo = user?.avatar?.url;
  const hasPhoto = photo && photo !== failed;
  return <img alt="" width={size} height={size} className={hasPhoto ? "shrink-0 rounded-full object-cover" : "shrink-0"}
    style={{ width: size, height: size }}
    src={hasPhoto ? photo : robot(user?._id || guest)}
    onError={() => setFailed(photo)} />;
}
