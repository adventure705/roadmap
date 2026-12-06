const investmentLinksColumn = '관련 글 링크';

function isInvestmentLinksColumn(label) {
    return String(label ?? '').replace(/\s+/g, '') === '관련글링크';
}

function ensureInvestmentLinksColumn(grid) {
    if (!grid?.cols || grid.cols.some(isInvestmentLinksColumn)) return grid;
    const index = grid.cols.findIndex(label => String(label).replace(/\s+/g, '') === '프로젝트영문');
    if (index < 0) return grid;

    const data = Object.fromEntries(Object.entries(grid.data || {}).map(([key, value]) => {
        const match = key.match(/^(\d+)-(\d+)$/);
        return match && Number(match[2]) >= index ? [`${match[1]}-${Number(match[2]) + 1}`, value] : [key, value];
    }));
    grid.cols.splice(index, 0, investmentLinksColumn);
    grid.data = data;
    if (grid.colColors?.length > index) grid.colColors.splice(index, 0, '');
    grid.colWidths ||= [];
    if (grid.colWidths.length < index + 1) grid.colWidths.length = index + 1;
    grid.colWidths.splice(index + 1, 0, 160);
    return grid;
}

function renderInvestmentLinks(value, blockId, row, column) {
    const escape = input => String(input).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const urls = new Set();
    for (const text of String(value).split(/\s+|[,;](?=\s*https?:\/\/)/i)) {
        if (!/^https?:\/\//i.test(text)) continue;
        try {
            const url = new URL(text.replace(/[,;]+$/, ''));
            urls.add(url.href);
        } catch {
            // Preserve unrecognized text in the editor so it can be corrected.
        }
    }
    const links = [...urls].map((url, index) =>
        `<a href="${escape(url)}" title="${escape(url)}" target="_blank" rel="noopener noreferrer" class="underline">링크 ${index + 1}</a>`).join(' ');
    return `<div class="px-2 py-1 text-sm">
        ${links ? `<div class="flex flex-wrap gap-x-2">${links}</div>` : ''}
        <details><summary class="cursor-pointer text-gray-400">${value ? '편집' : '링크 추가'}</summary>
            <textarea class="table-input" rows="3" aria-label="관련 글 링크" placeholder="https:// 링크를 줄마다 입력"
                onchange="updateCell('${blockId}', ${row}, ${column}, this.value)">\n${escape(value)}</textarea>
        </details>
    </div>`;
}
