(function (root) {
    'use strict';

    const { won, count, change, escapeHTML, metric, iconLabel, comparisonLine, periodLabel, renderSummary } = root.spendingAnalysisDisplay;

    function largestIncrease(merchants, baseline) {
        return merchants.reduce((best, row) => {
            const increase = row.current.total - baseline(row);
            return increase > (best?.increase ?? 0) ? { row, increase } : best;
        }, null);
    }

    function coaching(category, previousIncrease, typicalIncrease, hasPrevious) {
        const { stats, priorStats, typical, name } = category;
        const usePrevious = hasPrevious && stats.total > priorStats.total;
        const useTypical = typical != null && stats.total > typical;
        if (!usePrevious && !useTypical) {
            if (!hasPrevious && typical == null) return '비교 기준 만들기 · 이번 달 결제 횟수 기록';
            return '현재 소비 패턴 유지 · 다음 달 지출 다시 비교';
        }

        const increase = usePrevious ? previousIncrease : typicalIncrease;
        const merchant = increase?.row;
        if (!merchant) return '증가한 결제와 환불 내역 확인';
        const label = escapeHTML(merchant.name);
        if (!merchant.current.count) return `${label} · 환불 차이 확인`;
        const baselineCount = usePrevious ? merchant.previous.count : merchant.typicalCount;
        const baselineAverage = usePrevious ? merchant.previous.average : merchant.typicalAverage;
        if (!baselineCount || baselineAverage == null) return `${label} · 새로 늘어난 결제 확인`;
        const frequencyEffect = (merchant.current.count - baselineCount) * baselineAverage;
        const amountEffect = (merchant.current.average - baselineAverage) * merchant.current.count;
        if (frequencyEffect > 0 && frequencyEffect >= amountEffect) {
            const action = name === '식자재' || name === '배달' ? '소액 주문 묶기' : '반복 결제 줄이기';
            return `${label} · ${action} · ${count(merchant.current.count)} → ${count(Math.max(1, Math.round(baselineCount)))} 목표`;
        }
        if (amountEffect > 0) return `${label} · 가장 큰 결제 ${won(merchant.current.largest.amount)}부터 확인`;
        return `${label} · 환불 차이와 결제 내역 확인`;
    }

    function renderCategory(category, model, expanded) {
        const { name, stats, priorStats, typical, typicalCount, typicalAverage, lastYear, merchants } = category;
        const previousChange = model.hasPrevious ? stats.total - priorStats.total : null;
        const typicalChange = typical == null ? null : stats.total - typical;
        const previousIncrease = model.hasPrevious ? largestIncrease(merchants, row => row.previous.total) : null;
        const typicalIncrease = typical != null ? largestIncrease(merchants, row => row.typical) : null;
        const top = merchants.find(row => row.current.paid > 0);
        const largest = stats.largest;
        const comparison = item => item ? `${escapeHTML(item.row.name)} · ${change(item.increase)}` : '증가한 사용처 없음';
        const compare = (current, previous, usual, format) => comparisonLine(format(current), format(model.hasPrevious ? previous : null), format(usual));
        const rows = merchants.map(row => `<tr class="border-t border-white/10">
            <th scope="row" class="py-2 pr-4 text-left font-medium">${escapeHTML(row.name)}</th>
            <td class="py-2 pr-4 text-right">${won(row.current.total)}</td>
            <td class="py-2 pr-4 text-right">${model.hasPrevious ? `${won(row.previous.total)}<br><small>${change(row.current.total - row.previous.total)}</small>` : '—'}</td>
            <td class="py-2 pr-4 text-right">${row.typical == null ? '—' : `${won(row.typical)}<br><small>${change(row.current.total - row.typical)}</small>`}</td>
            <td class="py-2 pr-4 text-right">${compare(row.current.count, row.previous.count, row.typicalCount, count)}</td>
            <td class="py-2 text-right">${compare(row.current.average, row.previous.average, row.typicalAverage, won)}</td>
        </tr>`).join('');

        return `<details data-category="${escapeHTML(name)}" class="rounded-xl border border-white/10"${expanded ? ' open' : ''}>
            <summary class="cursor-pointer px-4 py-3">
                <strong>${escapeHTML(name)} · ${won(stats.total)}</strong>
                <span class="ml-2 inline-block text-sm">${periodLabel('previous')} ${change(previousChange)} · ${periodLabel('typical')} ${change(typicalChange)}</span>
            </summary>
            <div class="space-y-4 border-t border-white/10 p-4">
                <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    ${metric('💳', '지출액 비교', compare(stats.total, priorStats.total, typical, won))}
                    ${metric('🛍️', '가장 많이 쓴 곳', top ? `${escapeHTML(top.name)} · ${won(top.current.paid)} · 전체 결제액의 ${Math.round(top.current.paid / stats.paid * 100)}%` : '결제 없음')}
                    ${metric('📈', '전월보다 가장 많이 늘어난 곳', model.hasPrevious ? comparison(previousIncrease) : '자료 없음')}
                    ${metric('📊', '평소보다 가장 많이 늘어난 곳', typical != null ? comparison(typicalIncrease) : '자료 없음')}
                    ${metric('🧾', '결제 횟수', compare(stats.count, priorStats.count, typicalCount, count))}
                    ${metric('🏷️', '한 건당 결제액', compare(stats.average, priorStats.average, typicalAverage, won))}
                    ${metric('💰', '가장 큰 결제', largest ? `${escapeHTML(largest.name)} · ${won(largest.amount)}` : '결제 없음')}
                    ${stats.refunds ? metric('↩️', '이번 달 환불', won(stats.refunds)) : ''}
                    ${lastYear != null ? metric('📅', '작년 같은 달 대비', change(stats.total - lastYear)) : ''}
                </dl>
                ${rows ? `<div class="overflow-x-auto" tabindex="0" role="region" aria-label="${escapeHTML(name)} 사용처별 비교">
                    <table class="w-full whitespace-nowrap text-sm">
                        <caption class="pb-2 text-left font-semibold">사용처별 비교</caption>
                        <thead class="text-gray-400"><tr>
                            <th scope="col" class="pr-4 text-left">사용처</th><th scope="col" class="pr-4 text-right">${periodLabel('current')}</th>
                            <th scope="col" class="pr-4 text-right">${periodLabel('previous')} · 차이</th><th scope="col" class="pr-4 text-right">${periodLabel('typical')} · 차이</th>
                            <th scope="col" class="pr-4 text-right">결제 횟수</th><th scope="col" class="text-right">건당 금액</th>
                        </tr></thead><tbody>${rows}</tbody>
                    </table>
                </div>` : ''}
                <div class="rounded-lg bg-white/5 p-3">
                    <h4 class="font-semibold">${iconLabel('◎', '다음 달 코칭')}</h4>
                    <p class="mt-1 text-sm">${coaching(category, previousIncrease, typicalIncrease, model.hasPrevious)}</p>
                </div>
            </div>
        </details>`;
    }

    root.renderSpendingAnalysis = (years, year, month) => {
        const content = document.getElementById('spendingAnalysis');
        if (!content) return;
        const period = document.getElementById('spendingAnalysisPeriod');
        const fullMonth = document.getElementById('spendingAnalysisFullMonth');
        const [todayYear, todayMonth, todayDay] = new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
        }).format(new Date()).split('-').map(Number);
        const isCurrent = year === todayYear && month + 1 === todayMonth;
        const future = year > todayYear || (year === todayYear && month + 1 > todayMonth);
        const selection = `${year}-${month}`;
        const expanded = new Set(content.dataset.selection === selection
            ? Array.from(content.querySelectorAll('details[open]'), detail => detail.dataset.category) : []);
        content.dataset.selection = selection;
        period.hidden = !isCurrent;
        fullMonth.onchange = () => root.renderSpendingAnalysis(years, year, month);

        const day = isCurrent && !fullMonth.checked ? todayDay : null;
        const model = future ? null : root.buildSpendingAnalysis(years, year, month, day);
        if (!model?.hasCurrent) {
            content.innerHTML = '<p class="mt-3 text-sm text-gray-400">선택한 달에 분석할 카드 내역이 없습니다.</p>';
            return;
        }

        const coverage = model.recordedMonths
            ? `평소 · 직전 6개월 중 카드 내역이 있는 ${model.recordedMonths}개월의 중앙값`
            : '평소 · 비교할 카드 내역 없음';
        content.innerHTML = `<p class="mt-2 text-sm text-gray-400">${year}년 ${month + 1}월 · ${day ? `1~${day}일 같은 기간 비교` : '월 전체 비교'}<br>${coverage} · 지출액은 환불 차감</p>
            ${renderSummary(model)}
            <div class="spending-actions"><h4 class="font-semibold">항목별 소비 분석</h4>
                <div><button type="button" data-open="false" aria-controls="spendingCategories">모두 접기</button>
                <button type="button" data-open="true" aria-controls="spendingCategories">모두 펼치기</button></div>
            </div>
            <div id="spendingCategories" class="space-y-2">${model.categories.map(category => renderCategory(category, model, expanded.has(category.name))).join('')}</div>`;
        for (const button of content.querySelectorAll('.spending-actions button')) {
            button.onclick = () => {
                for (const category of content.querySelectorAll('#spendingCategories > details')) {
                    category.open = button.dataset.open === 'true';
                }
            };
        }
    };
})(typeof window !== 'undefined' ? window : globalThis);
