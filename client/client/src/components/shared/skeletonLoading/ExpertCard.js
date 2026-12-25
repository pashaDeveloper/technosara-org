/**
 * Title: Write a program using JavaScript on ExpertCard
 * Author: Hasibul Islam
 * Portfolio: https://devhasibulislam.vercel.app
 * Linkedin: https://linkedin.com/in/devhasibulislam
 * GitHub: https://github.com/devhasibulislam
 * Facebook: https://facebook.com/devhasibulislam
 * Instagram: https://instagram.com/devhasibulislam
 * Twitter: https://twitter.com/devhasibulislam
 * Pinterest: https://pinterest.com/devhasibulislam
 * WhatsApp: https://wa.me/8801906315901
 * Telegram: devhasibulislam
 * Date: 14, November 2023
 */

import React from "react";

const ExpertCard = () => {
  return (
    <section aria-hidden="true" className="flex min-w-0 flex-col gap-3 rounded-lg border border-transparent p-2 md:gap-4 md:p-4">
      <div className="aspect-square w-full rounded bg-gray-200" />
      <div className="flex min-w-0 flex-col gap-2 md:gap-4">
        <div className="h-5 w-3/4 rounded bg-gray-200 md:h-6" />
        <div className="h-5 rounded bg-gray-200" />
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="h-6 w-[84px] rounded bg-gray-200 md:h-[30px] md:w-28" />
          <div className="h-3.5 w-[78px] rounded bg-gray-200 md:h-4 md:w-[88px]" />
        </div>
      </div>
    </section>
  );
};

export default ExpertCard;
