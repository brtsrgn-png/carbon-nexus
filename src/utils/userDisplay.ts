/** Name and initials shown for the signed-in user; Header and Sidebar must use the same ones. */
export const getUserDisplay = (fullName?: string | null, email?: string | null) => {
    const name = fullName?.trim() || email?.split('@')[0] || 'Kullanıcı';
    const words = name.split(/\s+/);
    const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2);
    return { name, initials: letters.toLocaleUpperCase('tr-TR') };
};
