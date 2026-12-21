export function menuNotice(names) {
    const clean = [];
    const seen = new Set();
    for (const name of names) {
        const text = String(name).replace(/[\x00-\x1f\x7f]+/g, " ").trim();
        const key = text.toLowerCase();
        if (!text || seen.has(key)) continue;
        seen.add(key);
        clean.push(text.slice(0, 70));
    }
    const shown = [];
    for (const name of clean) {
        if ([...shown, name].join(", ").length > 190) break;
        shown.push(name);
    }
    return {
        title: clean.length ? "New at Apna Baithak" : "Apna Baithak menu update",
        body: shown.length
            ? shown.join(", ") + (shown.length < clean.length ? ` +${clean.length - shown.length} more` : "")
            : "Our menu has changed. See what’s available today.",
        url: "/menu",
        tag: "apna-menu-update",
    };
}
