/**
 * Ready-made post templates: no AI needed. The team picks one, fills the blanks and gets
 * a draft. Pure data and functions, shared by the browser preview and the server.
 *
 * Text rules (checked by tests): no phone numbers or links (the Call / website button
 * does that), every {blank} is listed in `fields`, and the filled text passes postIssues.
 * The posts say "tap Call", so template posts always get the Call button.
 */
import type { Language } from "@/lib/clients/schema";
import type { TopicType } from "./rules";

export const TEMPLATE_FIELDS = {
  business: { label: "Business name", placeholder: "Rajasthan Battery House" },
  area: { label: "Area", placeholder: "Sitapura, Jaipur" },
  product: { label: "Product", placeholder: "Exide Inva Tubular 150Ah" },
  offer: { label: "Offer", placeholder: "₹1,500 off" },
  till: { label: "Offer valid till", placeholder: "31 December" },
  brands: { label: "Brands you sell", placeholder: "Exide, Amaron, Luminous" },
} as const;
export type TemplateField = keyof typeof TEMPLATE_FIELDS;

/** Longest value a blank may take, so a filled post stays short and tidy. */
export const TEMPLATE_FIELD_MAX = 100;

export interface PostTemplate {
  key: string;
  industry: "battery";
  title: string;
  topicType: TopicType;
  fields: readonly TemplateField[];
  text: Record<Language, string>;
}

const BASE = ["business", "area"] as const;

export const POST_TEMPLATES: readonly PostTemplate[] = [
  {
    key: "battery-offer",
    industry: "battery",
    title: "Offer / discount",
    topicType: "OFFER",
    fields: [...BASE, "product", "offer", "till"],
    text: {
      en: "🔋 Special offer at {business}!\n{product}: {offer}. Offer valid till {till}.\n\nGenuine products, full company warranty and free fitting. Visit our shop in {area} or tap Call below.",
      hi: "🔋 {business} में खास ऑफ़र!\n{product}: {offer}। ऑफ़र {till} तक।\n\nअसली कंपनी का माल, पूरी कंपनी वारंटी और मुफ़्त फिटिंग। {area} में हमारी दुकान पर आइए या नीचे Call बटन दबाइए।",
      hinglish:
        "🔋 {business} mein special offer!\n{product}: {offer}. Offer sirf {till} tak.\n\nGenuine company maal, poori company warranty aur free fitting. {area} mein hamari dukaan par aaiye ya neeche Call button dabaiye.",
    },
  },
  {
    key: "battery-new-stock",
    industry: "battery",
    title: "New stock arrived",
    topicType: "STANDARD",
    fields: [...BASE, "product"],
    text: {
      en: "New stock just arrived! 🔋\n{product} is now available at {business}, {area}.\n\nGenuine products with full company warranty. Visit us or tap Call to check the price and availability.",
      hi: "नया स्टॉक आ गया है! 🔋\n{product} अब {business}, {area} में उपलब्ध है।\n\nअसली कंपनी का माल, पूरी वारंटी के साथ। दाम और स्टॉक जानने के लिए दुकान पर आइए या Call बटन दबाइए।",
      hinglish:
        "Naya stock aa gaya hai! 🔋\n{product} ab {business}, {area} mein available hai.\n\nGenuine maal, poori warranty ke saath. Price aur stock jaanne ke liye dukaan par aaiye ya Call button dabaiye.",
    },
  },
  {
    key: "battery-summer-ready",
    industry: "battery",
    title: "Get ready for summer power cuts",
    topicType: "STANDARD",
    fields: BASE,
    text: {
      en: "Summer is here, and so are power cuts. ☀️\nGet your inverter and battery checked now so they don't let you down when you need them most. At {business}, {area}, we check the water level, charging and backup time.\n\nTap Call to book a check-up.",
      hi: "गर्मी आ गई, बिजली कटौती भी! ☀️\nअपने इन्वर्टर और बैटरी की जाँच अभी करवा लीजिए, ताकि ज़रूरत के समय धोखा न दें। {business}, {area} में हम बैटरी का पानी, चार्जिंग और बैकअप, सब चेक करते हैं।\n\nजाँच के लिए Call बटन दबाइए।",
      hinglish:
        "Garmi aa gayi, power cut bhi! ☀️\nApne inverter aur battery ka check-up abhi karwa lijiye, taaki zaroorat ke waqt dhoka na de. {business}, {area} mein hum battery ka paani, charging aur backup, sab check karte hain.\n\nCheck-up ke liye Call button dabaiye.",
    },
  },
  {
    key: "battery-care-tip",
    industry: "battery",
    title: "Battery care tip",
    topicType: "STANDARD",
    fields: BASE,
    text: {
      en: "💡 Battery care tip from {business}\n\n• Check the water level in your inverter battery every 2 months and top up only with distilled water.\n• Keep the battery in a dry, airy place.\n• Let it charge fully at least once a week.\n\nA little care makes your battery last years longer. Need help? Visit us in {area}.",
      hi: "💡 {business} की ओर से बैटरी देखभाल की टिप\n\n• इन्वर्टर बैटरी का पानी हर 2 महीने में देखिए और सिर्फ़ डिस्टिल्ड वॉटर ही डालिए।\n• बैटरी को सूखी और हवादार जगह पर रखिए।\n• हफ़्ते में कम से कम एक बार पूरा चार्ज होने दीजिए।\n\nथोड़ी सी देखभाल से बैटरी सालों ज़्यादा चलती है। मदद चाहिए? {area} में हमारी दुकान पर आइए।",
      hinglish:
        "💡 {business} ki taraf se battery care tip\n\n• Inverter battery ka paani har 2 mahine mein check kijiye aur sirf distilled water hi daaliye.\n• Battery ko sookhi aur hawadaar jagah par rakhiye.\n• Hafte mein kam se kam ek baar poora charge hone dijiye.\n\nThodi si dekhbhaal se battery saalon zyada chalti hai. Madad chahiye? {area} mein hamari dukaan par aaiye.",
    },
  },
  {
    key: "battery-exchange",
    industry: "battery",
    title: "Old battery exchange",
    topicType: "STANDARD",
    fields: BASE,
    text: {
      en: "Old battery giving less backup? 🔄\nExchange it at {business} and get a good price for your old battery on a new one.\n\nWe help you pick the right battery for your inverter, car or bike. Visit us in {area} or tap Call.",
      hi: "पुरानी बैटरी कम बैकअप दे रही है? 🔄\n{business} में पुरानी बैटरी बदलिए और नई बैटरी पर पुरानी का अच्छा दाम पाइए।\n\nआपके इन्वर्टर, कार या बाइक के लिए सही बैटरी चुनने में हम मदद करते हैं। {area} में आइए या Call बटन दबाइए।",
      hinglish:
        "Purani battery kam backup de rahi hai? 🔄\n{business} mein purani battery exchange kijiye aur nayi battery par purani ka achha daam paaiye.\n\nAapke inverter, car ya bike ke liye sahi battery chunne mein hum madad karte hain. {area} mein aaiye ya Call button dabaiye.",
    },
  },
  {
    key: "battery-free-checkup",
    industry: "battery",
    title: "Free battery check-up",
    topicType: "STANDARD",
    fields: BASE,
    text: {
      en: "Free battery check-up at {business}! ✅\nBring your car, bike or inverter battery to our shop in {area}. We'll test its health in minutes and tell you honestly if it needs a charge, a service or a replacement.\n\nNo charge for the check-up.",
      hi: "{business} में मुफ़्त बैटरी जाँच! ✅\nअपनी कार, बाइक या इन्वर्टर की बैटरी {area} में हमारी दुकान पर लाइए। हम कुछ ही मिनट में उसकी हालत जाँचकर ईमानदारी से बताएँगे कि चार्ज, सर्विस या नई बैटरी चाहिए।\n\nजाँच का कोई पैसा नहीं।",
      hinglish:
        "{business} mein free battery check-up! ✅\nApni car, bike ya inverter ki battery {area} mein hamari dukaan par laaiye. Hum kuch hi minute mein uski haalat check karke imaandaari se batayenge ki charge, service ya nayi battery chahiye.\n\nCheck-up ka koi paisa nahi.",
    },
  },
  {
    key: "battery-why-us",
    industry: "battery",
    title: "Genuine products and warranty",
    topicType: "STANDARD",
    fields: [...BASE, "brands"],
    text: {
      en: "Why buy from {business}? 🛡️\n• 100% genuine {brands} batteries\n• Full company warranty with a proper bill\n• Free fitting and old battery exchange\n• Honest advice from an experienced team\n\nVisit us in {area} or tap Call below.",
      hi: "{business} से ही क्यों ख़रीदें? 🛡️\n• 100% असली {brands} बैटरियाँ\n• पक्के बिल के साथ पूरी कंपनी वारंटी\n• मुफ़्त फिटिंग और पुरानी बैटरी एक्सचेंज\n• अनुभवी टीम की सही सलाह\n\n{area} में हमारी दुकान पर आइए या Call बटन दबाइए।",
      hinglish:
        "{business} se hi kyun khareedein? 🛡️\n• 100% genuine {brands} batteries\n• Pakke bill ke saath poori company warranty\n• Free fitting aur purani battery exchange\n• Experienced team ki sahi salah\n\n{area} mein hamari dukaan par aaiye ya Call button dabaiye.",
    },
  },
];

/** Templates for a client's type of business (only battery dealers so far). */
export const templatesFor = (industry: string | null) =>
  POST_TEMPLATES.filter((t) => t.industry === industry);

export const findTemplate = (key: string) => POST_TEMPLATES.find((t) => t.key === key) ?? null;

/** Blanks used in a template text, in order of first use. */
export const blanksIn = (text: string) => [
  ...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1])),
];

/** Fill the blanks. Lists the fields still empty; their blanks stay visible as {name}. */
export function fillTemplate(
  template: PostTemplate,
  language: Language,
  values: Partial<Record<TemplateField, string>>,
): { body: string; missing: TemplateField[] } {
  const missing = template.fields.filter((f) => !values[f]?.trim());
  const body = template.text[language].replace(/\{(\w+)\}/g, (whole, name: string) => {
    const v = values[name as TemplateField]?.trim();
    return v ? v : whole;
  });
  return { body, missing };
}
