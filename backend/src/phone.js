// বাংলা/ইংরেজি অঙ্ক মিলিয়ে ফোন নম্বর স্বাভাবিক করা: 01XXXXXXXXX
const BN = '০১২৩৪৫৬৭৮৯';
function toEnDigits(v) { return String(v == null ? '' : v).replace(/[০-৯]/g, (d) => String(BN.indexOf(d))); }
function normPhone(v) {
  let d = toEnDigits(v).replace(/\D/g, '');
  if (d.startsWith('880')) d = d.slice(2);
  if (d.length === 10 && d.startsWith('1')) d = '0' + d;
  return /^01\d{9}$/.test(d) ? d : null;
}
const toInt = (v) => { const n = parseInt(toEnDigits(v).replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : null; };
module.exports = { normPhone, toEnDigits, toInt };
