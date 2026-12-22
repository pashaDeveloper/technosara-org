const path = require('node:path');

module.exports = function loginCode(code) {
  if (!/^[0-9]{6}$/.test(code)) throw new Error('Invalid login code');
  const subject = 'کد ورود به تکنوسرا';
  const notice = 'این کد را در اختیار دیگران قرار ندهید. اگر شما درخواست ورود نداده‌اید، این ایمیل را نادیده بگیرید.';
  return {
    subject,
    text: `${subject}: ${code}\nاین کد ۲ دقیقه اعتبار دارد.\n${notice}`,
    attachments: [{
      filename: 'technosara.png',
      path: path.join(__dirname, 'technosara.png'),
      cid: 'logo@technosara',
      contentDisposition: 'inline',
    }],
    html: `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${subject}</title>
</head>
<body style="margin:0;background:#edf7f6">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">کد یک‌بارمصرف شما برای ورود به تکنوسرا تا ۲ دقیقه معتبر است.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#edf7f6">
    <tr><td align="center" style="padding:36px 12px">
      <table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff"
        style="max-width:480px;border:1px solid #d6e8e6;border-radius:22px;font-family:Tahoma,Arial,sans-serif;color:#112d3a">
        <tr><td align="center" bgcolor="#102638" style="border-radius:21px 21px 0 0;padding:16px;border-bottom:4px solid #16b6a1">
          <img src="cid:logo@technosara" alt="تکنوسرا" width="188" style="display:block;max-width:100%;height:auto;color:#ffffff">
        </td></tr>
        <tr><td align="center" style="padding:32px 7% 26px">
          <h1 style="font-size:22px;line-height:34px;margin:0 0 10px">${subject}</h1>
          <p style="font-size:14px;line-height:26px;margin:0 0 22px;color:#46616b">کد زیر را در صفحه ورود وارد کنید.</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr><td align="center" bgcolor="#e7faf4" style="border:1px dashed #7bcdbb;border-radius:14px;padding:18px 0">
              <div dir="ltr" style="color:#00695c;font:bold 34px/44px 'Courier New',monospace;letter-spacing:6px;padding-left:6px">${code}</div>
            </td></tr>
          </table>
          <p style="font-size:14px;line-height:26px;margin:16px 0 0;color:#46616b">این کد <strong style="color:#00695c">۲ دقیقه</strong> اعتبار دارد.</p>
        </td></tr>
        <tr><td align="center" style="border-top:1px solid #e3edee;padding:19px 7% 23px;font-size:13px;line-height:25px;color:#546a75">${notice}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
};
