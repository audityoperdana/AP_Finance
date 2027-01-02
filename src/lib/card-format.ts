/** 1234567890123456 menjadi 1234 5678 9012 3456 */
export const groupDigits = (n: string) => n.replace(/(.{4})(?=.)/g, "$1 ");
