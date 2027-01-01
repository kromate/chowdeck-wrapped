export const isLine = (words) => words.length > 0;
export const toLines = (page) => {
    const words = page.items.flatMap(({ text, x, y, width, height }) => {
        const perCharacter = width / (text.length || 1);
        return Array.from(text.matchAll(/\S+/g), (match) => ({
            text: match[0],
            left: x + match.index * perCharacter,
            right: x + (match.index + match[0].length) * perCharacter,
            y,
            size: height || 8
        }));
    });
    const lines = [];
    for (const word of words.sort((a, b) => a.y - b.y || a.left - b.left)) {
        const line = lines[lines.length - 1];
        if (line && word.y - line[0].y <= word.size * 0.4)
            line.push(word);
        else
            lines.push([word]);
    }
    return lines.map((line) => joinSplitWords(line.sort((a, b) => a.left - b.left)));
};
const joinSplitWords = ([first, ...rest]) => rest.reduce((joined, word) => {
    const previous = joined[joined.length - 1];
    if (previous && Math.abs(word.left - previous.right) < word.size * 0.08) {
        joined[joined.length - 1] = {
            ...previous,
            text: previous.text + word.text,
            right: word.right
        };
    }
    else {
        joined.push(word);
    }
    return joined;
}, [first]);
export const toCells = (words, gap) => {
    const cells = [];
    for (const word of [...words].sort((a, b) => a.left - b.left)) {
        const cell = cells[cells.length - 1];
        if (cell && word.left - cell.right < word.size * gap) {
            cell.words.push(word);
            cell.right = Math.max(cell.right, word.right);
        }
        else {
            cells.push({ words: [word], right: word.right });
        }
    }
    return cells.map((cell) => cell.words.sort((a, b) => a.y - b.y || a.left - b.left));
};
export const textOf = (words) => words.map((word) => word.text).join(' ');
