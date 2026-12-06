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

function parseInvestmentLinks(value) {
    const urls = new Map();
    for (const line of String(value).split(/\r?\n/)) {
        const titled = line.trim().match(/^(.+?)\s*\|\s*(https?:\/\/\S+)$/i);
        const markdown = line.trim().match(/^\[([^\]]+)\]\((https?:\/\/\S+)\)$/i);
        const entry = titled || markdown;
        const candidates = entry ? [entry[2]] : line.split(/\s+|[,;](?=\s*https?:\/\/)/i);
        for (const text of candidates) {
            if (!/^https?:\/\//i.test(text)) continue;
            try {
                const url = new URL(entry ? text : text.replace(/[,;]+$/, ''));
                if (!urls.has(url.href) || entry) urls.set(url.href, entry?.[1].trim() || investmentLinkLabel(url));
            } catch {
                // Preserve unrecognized text in the editor so it can be corrected.
            }
        }
    }
    return urls;
}

function investmentLinkLabel(url) {
    const segment = url.pathname.split('/').filter(Boolean).at(-1);
    if (segment && !/^\d+$/.test(segment)) {
        try {
            return decodeURIComponent(segment).replace(/\.(html?|aspx?)$/i, '').replace(/[-_]+/g, ' ').trim() || url.hostname;
        } catch {
            return url.hostname;
        }
    }
    return segment ? `${url.hostname} · ${segment}` : url.hostname;
}

function renderInvestmentLinks(value, blockId, row, column) {
    const escape = input => String(input).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const links = [...parseInvestmentLinks(value)].map(([url, title]) =>
        `<a href="${escape(url)}" title="${escape(url)}" target="_blank" rel="noopener noreferrer" class="underline break-words px-2">${escape(title)}</a>`).join('');
    return `<div class="px-2 py-1 text-sm cursor-text"${links ? ` title="빈 곳을 두 번 클릭해 링크 편집" ondblclick="if (!event.target.closest('a, details')) { this.querySelector('details').open = true; this.querySelector('textarea').focus(); }"` : ''}>
        ${links ? `<div class="grid grid-flow-col auto-cols-[minmax(6rem,1fr)] items-start divide-x divide-white/10 overflow-x-auto py-1">${links}</div>` : ''}
        <details><summary class="cursor-pointer text-gray-400${links ? ' sr-only focus:not-sr-only' : ''}">${value ? '링크 편집' : '링크 추가'}</summary>
            <textarea class="table-input" rows="3" aria-label="관련 글 링크" placeholder="글 제목 | https://주소 (한 줄에 하나씩)"
                onchange="updateCell('${blockId}', ${row}, ${column}, this.value)">\n${escape(value)}</textarea>
        </details>
    </div>`;
}
