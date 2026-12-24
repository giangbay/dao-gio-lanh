/** Tên bàn trong câu: "bàn 4", "bàn T2-05"; bàn đặt tên riêng như "Ban công 1" thì giữ nguyên. */
export const tableLabel = (name) => (/^\S*\d\S*$/.test(name) ? `bàn ${name}` : name);
/** Tên bàn đứng đầu dòng: "Bàn 4". */
export const tableTitle = (name) => tableLabel(name).replace(/^bàn /, "Bàn ");
