// Pakistani mobile: exactly 11 digits starting 03. +923xxxxxxxxx is
// accepted and normalized to the 03 form.
export function normalizePhone(value) {
  let digits = String(value || "").replace(/[\s\-()]/g, "");
  if (digits.startsWith("+92")) digits = "0" + digits.slice(3);
  else if (digits.startsWith("92") && digits.length === 12)
    digits = "0" + digits.slice(2);
  return digits;
}

export function phoneError(value) {
  if (!String(value || "").trim()) return "Phone number is required";
  if (!/^03\d{9}$/.test(normalizePhone(value)))
    return "Phone number must be 11 digits (03xxxxxxxxx)";
  return "";
}
