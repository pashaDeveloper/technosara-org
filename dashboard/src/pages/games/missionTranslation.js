const fields = ['title', 'chapter', 'description'];
const persian = text => /[\u0621-\u063a\u0641-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]/.test(text);
const needsTranslation = text => typeof text === 'string' && /[a-z]/i.test(text) && !persian(text);
export const untranslatedMission = row => fields.some(field => needsTranslation(row[field]));

const labels = { chapter: 'فصل', mission: 'مرحله', level: 'مرحله', act: 'پرده', part: 'بخش', episode: 'قسمت' };
export async function translateMissions(rows, request, active, progress) {
  const result = rows.slice();
  const work = new Map();
  rows.forEach((row,index) => {
    for (const field of fields) {
      if (!needsTranslation(row[field])) continue;
      const text = row[field].trim();
      if (!work.has(text)) work.set(text, []);
      work.get(text).push({index,field});
    }
  });
  const texts = [...work.keys()];
  let failures = 0;
  for (let start=0; start<texts.length && active() && failures<6; start+=3) {
    await Promise.all(texts.slice(start,start+3).map(async text => {
      const match = /^(chapter|level|mission|act|part|episode)\s*#?\s*(\d+)$/i.exec(text);
      let value = match && labels[match[1].toLowerCase()] + ' ' + match[2].replace(/\d/g, n=>'۰۱۲۳۴۵۶۷۸۹'[n]);
      if (!value) {
        for (let attempt=0; attempt<2 && active(); attempt++) {
          try {
            value = (await request(text))?.trim();
            if (value && persian(value)) break;
          } catch (error) {
            if (attempt || [400,401,403,429].includes(error?.status)) break;
            await new Promise(resolve => setTimeout(resolve, 600));
          }
        }
        failures = value ? 0 : failures + 1;
      }
      if (!value || !persian(value)) return;
      for (const {index,field} of work.get(text)) result[index] = {...result[index],[field]:value};
    }));
    if (active()) progress(result.slice(), Math.min(start+3,texts.length), texts.length);
  }
  return result;
}
