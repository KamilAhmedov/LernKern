/**
 * Lower case for finding and comparing text in every app language. "I", "ı", "İ" and "i" all
 * become "i": "istanbul" finds "İstanbul", "isik" and "ışık" find "IŞIK", and "ingenieur" finds
 * "Ingenieur" (Turkish lower case would make that "ıngenieur"). Matches the backend's fold_case.
 */
export const foldCase = (text: string) => text.toLowerCase().replace(/\u0307/g, "").replace(/ı/g, "i");
