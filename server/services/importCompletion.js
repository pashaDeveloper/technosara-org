function completion(doc, kind) {
  const keys = kind === 'trophy' ? ['name', 'description', 'locked_description'] : ['title', 'description', 'short_description'];
  const translated = keys.every(key => !(doc[`${key}_en`] || doc[key]) || Boolean(doc[`${key}_fa`]));
  const image = kind === 'trophy' ? doc.icon_url : doc.image;
  const isStored = (copies, url) => ['arvan', 'cloudinary'].some(provider => copies?.[provider]?.image?.url === url);
  const uploaded = (!image || isStored(doc.image_storage, image)) &&
    (kind !== 'dlc' || (doc.screenshots || []).every((url, index) => isStored(doc.screenshot_storage?.[index], url)));
  // Older DLC imports may still carry translation errors despite having saved the original text.
  const blocked = doc.import_errors?.some(code => kind !== 'dlc' || !code.startsWith('translation:'));
  return { registered: true, translated, uploaded, complete: (kind === 'dlc' || translated) && uploaded && !blocked };
}
module.exports = { completion };
