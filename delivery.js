(() => {
    let selectedMonth = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit'
    }).format(new Date());

    function movePeriod(months) {
        const [year, month] = selectedMonth.split('-').map(Number);
        const next = new Date(Date.UTC(year, month - 1 + months, 1));
        if (next.getUTCFullYear() < 1000 || next.getUTCFullYear() > 9999) return;
        selectedMonth = next.toISOString().slice(0, 7);
        refresh();
    }
    const status = document.getElementById('delivery-status');
    const table = document.getElementById('delivery-orders');
    const ranking = document.getElementById('delivery-ranking');
    const importInput = document.getElementById('delivery-import');
    let collection;
    importInput.disabled = true;

    function monthDocument(month) {
        return collection.doc(`delivery_orders_${month}`);
    }
    let readVersion = 0;
    let view = 'monthly';
    let monthOrders = [];
    let yearOrders = [];
    const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();
    const sortState = { monthly: null, annual: null };

    function compareValues(a, b) {
        return typeof a === 'string' ? a.localeCompare(b, 'ko') : a - b;
    }

    function sortRows(rows, kind, value) {
        const sort = sortState[kind];
        if (!sort) return rows;
        return [...rows].sort((a, b) => sort.direction * compareValues(value(a, sort.key), value(b, sort.key)));
    }

    function bindSort(kind, selector, defaultKey, update) {
        const buttons = [...document.querySelectorAll(selector)];
        const keyFor = button => kind === 'monthly' ? button.dataset.sort : button.dataset.annualSort;
        function renderIndicators() {
            const sort = sortState[kind] || { key: defaultKey, direction: -1 };
            for (const button of buttons) {
                const header = button.closest('th');
                const active = keyFor(button) === sort.key;
                const direction = sort.direction === 1 ? 'ascending' : 'descending';
                if (active) header.setAttribute('aria-sort', direction);
                else header.removeAttribute('aria-sort');
                button.querySelector('span').textContent = sortState[kind] && active ? (sort.direction === 1 ? '↑' : '↓') : '';
            }
        }
        for (const button of buttons) {
            button.addEventListener('click', () => {
                const key = keyFor(button);
                const current = sortState[kind];
                if (current?.key === key) {
                    sortState[kind] = current.direction === 1 ? { key, direction: -1 } : null;
                } else {
                    sortState[kind] = { key, direction: 1 };
                }
                renderIndicators();
                update();
            });
        }
        renderIndicators();
    }

    function totalsByStore(orders) {
        const stores = new Map();
        for (const order of orders) {
            if (order.canceledAmount) continue;
            if (!stores.has(order.store)) {
                stores.set(order.store, { store: order.store, amount: 0, count: 0, months: Array(12).fill(0) });
            }
            const entry = stores.get(order.store);
            entry.amount += order.amount;
            entry.count++;
            entry.months[Number(order.date.slice(5, 7)) - 1] += order.amount;
        }
        return [...stores.values()].sort((a, b) => b.amount - a.amount || b.count - a.count || a.store.localeCompare(b.store, 'ko'));
    }
    let importing = false;
    const amountFormat = new Intl.NumberFormat('ko-KR');
    const money = amount => amountFormat.format(amount) + '원';

    function validateMonths(input) {
        if (!input || Array.isArray(input) || typeof input !== 'object' || !Object.keys(input).length) {
            throw new Error('월별 주문 내역이 들어 있는 JSON 파일을 선택하세요.');
        }
        const result = {};
        for (const [key, orders] of Object.entries(input)) {
            if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key) || !Array.isArray(orders)) throw new Error('조회 월 형식이 올바르지 않습니다.');
            result[key] = orders.map(order => {
                const { date, store, amount, canceledAmount } = order ?? {};
                const parsed = new Date(date + 'T00:00:00Z');
                if (typeof date !== 'string' || !date.startsWith(key + '-') ||
                    !Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date ||
                    typeof store !== 'string' || !store.trim() || !Number.isSafeInteger(amount) || amount < 0 ||
                    (canceledAmount !== undefined && (!Number.isSafeInteger(canceledAmount) || canceledAmount <= 0 || amount !== 0))) {
                    throw new Error(key + '에 유효하지 않은 주문이 있습니다.');
                }
                return canceledAmount === undefined ? { date, store: store.trim(), amount } : { date, store: store.trim(), amount, canceledAmount };
            }).sort((a, b) => b.date.localeCompare(a.date));
        }
        return result;
    }

    function renderPeriod() {
        const [year, month] = selectedMonth.split('-').map(Number);
        document.getElementById('delivery-year').textContent = year + '년';
        document.getElementById('delivery-month').textContent = month + '월';
        document.getElementById('delivery-period').textContent = view === 'annual' ? year + '년' : year + '년 ' + month + '월';
        document.getElementById('delivery-annual-heading').textContent = year + '년 배달 대시보드';
    }

    function renderMonthly() {
        table.replaceChildren();
        const sortedOrders = sortRows(monthOrders, 'monthly', (order, key) => key === 'weekday' ? weekday(order.date) : order[key]);
        for (const order of sortedOrders) {
            const row = document.createElement('tr');
            row.className = 'border-t border-white/10';
            const weekdayText = '일월화수목금토'[weekday(order.date)] + '요일';
            for (const value of [order.date, weekdayText, order.store, money(order.amount)]) {
                const cell = row.insertCell();
                cell.className = 'px-4 py-3';
                cell.textContent = value;
            }
            row.cells[0].classList.add('whitespace-nowrap');
            row.cells[1].classList.add('whitespace-nowrap');
            row.cells[3].classList.add('text-right', 'whitespace-nowrap', 'tabular-nums');
            if (order.canceledAmount) {
                const canceled = document.createElement('small');
                canceled.className = 'block text-slate-400';
                canceled.textContent = money(order.canceledAmount) + ' 취소';
                row.cells[3].append(canceled);
            }
            table.append(row);
        }
        document.getElementById('delivery-empty').hidden = monthOrders.length > 0;
        document.getElementById('delivery-total').textContent = monthOrders.length + '건 · ' + money(monthOrders.reduce((sum, order) => sum + order.amount, 0));
    }

    function renderRanking() {
        const podium = document.getElementById('delivery-podium');
        podium.replaceChildren();
        ranking.replaceChildren();
        const sorted = totalsByStore(monthOrders);
        const max = sorted[0]?.amount || 1;
        podium.hidden = !sorted.length;
        for (const [index, { store, amount, count }] of sorted.slice(0, 3).entries()) {
            const item = document.createElement('li');
            item.className = 'delivery-medal';
            const medal = document.createElement('span');
            medal.setAttribute('aria-hidden', 'true');
            medal.textContent = ['🥇', '🥈', '🥉'][index] + ' ';
            const name = document.createElement('strong');
            name.textContent = (index + 1) + '위 ' + store;
            const detail = document.createElement('p');
            detail.className = 'text-sm mt-1';
            detail.textContent = money(amount) + ' · ' + count + '회';
            item.append(medal, name, detail);
            podium.append(item);
        }
        for (const [index, { store, amount }] of sorted.entries()) {
            const item = document.createElement('li');
            item.className = 'delivery-rank';
            const label = document.createElement('span');
            const value = document.createElement('span');
            const bar = document.createElement('meter');
            label.textContent = (index + 1) + '위 ' + store;
            value.textContent = money(amount);
            bar.max = max;
            bar.value = amount;
            bar.setAttribute('aria-label', store + ' ' + money(amount));
            item.append(label, value, bar);
            ranking.append(item);
        }
        document.getElementById('delivery-no-spend').hidden = sorted.length > 0;
    }

    function renderAnnual() {
        const stores = totalsByStore(yearOrders);
        const tbody = document.getElementById('delivery-annual-orders');
        const footer = document.getElementById('delivery-annual-totals');
        tbody.replaceChildren();
        footer.replaceChildren();
        const monthTotals = Array(12).fill(0);
        let total = 0;
        let count = 0;
        for (const entry of stores) {
            total += entry.amount;
            count += entry.count;
            entry.months.forEach((amount, index) => { monthTotals[index] += amount; });
        }
        function appendRow(parent, name, amount, frequency, months) {
            const row = document.createElement('tr');
            const label = document.createElement('th');
            label.scope = 'row';
            label.textContent = name;
            row.append(label);
            for (const value of [money(amount), frequency + '회', ...months.map(value => value ? money(value) : '—')]) {
                row.insertCell().textContent = value;
            }
            parent.append(row);
        }
        const sorted = sortRows(stores, 'annual', (entry, key) => entry[key] ?? entry.months[Number(key)]);
        for (const entry of sorted) appendRow(tbody, entry.store, entry.amount, entry.count, entry.months);
        if (stores.length) appendRow(footer, '합계', total, count, monthTotals);
        document.getElementById('delivery-annual-summary').textContent = stores.length + '개 가게 · ' + count + '회 · ' + money(total);
        document.getElementById('delivery-annual-empty').hidden = stores.length > 0;
        document.getElementById('delivery-annual-grid').hidden = stores.length === 0;
    }

    bindSort('monthly', '[data-sort]', 'date', renderMonthly);
    bindSort('annual', '[data-annual-sort]', 'amount', renderAnnual);
    const viewButtons = [...document.querySelectorAll('[data-delivery-view]')];
    for (const button of viewButtons) {
        button.addEventListener('click', () => {
            const next = button.dataset.deliveryView;
            if (next === view) return;
            view = next;
            for (const control of viewButtons) control.setAttribute('aria-pressed', String(control.dataset.deliveryView === view));
            document.getElementById('delivery-monthly').hidden = view !== 'monthly';
            document.getElementById('delivery-annual').hidden = view !== 'annual';
            document.getElementById('delivery-month-controls').hidden = view === 'annual';
            refresh();
        });
    }

    document.querySelectorAll('[data-year-step], [data-month-step]').forEach(button => {
        const step = button.dataset.yearStep ? Number(button.dataset.yearStep) * 12 : Number(button.dataset.monthStep);
        button.addEventListener('click', () => movePeriod(step));
    });
    function describeError(error) {
        if (error.code === 'permission-denied') return '공유 저장소에 접근할 수 없습니다.';
        return error.message;
    }

    async function refresh() {
        const version = ++readVersion;
        const currentView = view;
        const key = selectedMonth;
        const year = key.slice(0, 4);
        renderPeriod();
        if (currentView === 'annual') {
            yearOrders = [];
            renderAnnual();
        } else {
            monthOrders = [];
            renderMonthly();
            renderRanking();
        }
        if (!collection) return false;
        status.textContent = currentView === 'annual' ? '연간 주문 내역을 불러오는 중입니다.' : '선택한 달의 주문 내역을 불러오는 중입니다.';
        try {
            const keys = currentView === 'annual'
                ? Array.from({ length: 12 }, (_, index) => year + '-' + String(index + 1).padStart(2, '0'))
                : [key];
            const snapshots = await Promise.all(keys.map(month => monthDocument(month).get({ source: 'server' })));
            if (version !== readVersion) return false;
            const orders = snapshots.flatMap((snapshot, index) => {
                const month = keys[index];
                return snapshot.exists ? validateMonths({ [month]: snapshot.data().orders })[month] : [];
            });
            if (currentView === 'annual') {
                yearOrders = orders;
                renderAnnual();
            } else {
                monthOrders = orders;
                renderMonthly();
                renderRanking();
            }
            status.textContent = '';
            return true;
        } catch (error) {
            if (version === readVersion) status.textContent = '주문 내역을 읽지 못했습니다. ' + describeError(error);
            return false;
        }
    }

    importInput.addEventListener('change', async () => {
        const file = importInput.files[0];
        if (!file || !collection || importing) return;
        importing = true;
        importInput.disabled = true;
        try {
            const incoming = validateMonths(JSON.parse(await file.text()));
            const entries = Object.entries(incoming);
            if (entries.length > 500) throw new Error('한 번에 최대 500개월을 가져올 수 있습니다.');
            status.textContent = '주문 내역을 클라우드에 저장하는 중입니다.';
            const batch = collection.firestore.batch();
            for (const [key, orders] of entries) batch.set(monthDocument(key), { orders });
            await batch.commit();
            selectedMonth = Object.keys(incoming).sort().at(-1);
            if (await refresh()) {
                const count = Object.values(incoming).reduce((sum, orders) => sum + orders.length, 0);
                status.textContent = entries.length + '개월 · ' + count + '건을 클라우드에 저장했습니다.';
            }
        } catch (error) {
            status.textContent = '가져오지 못했습니다. ' + describeError(error);
        } finally {
            importing = false;
            importInput.disabled = false;
            importInput.value = '';
        }
    });

    async function connect() {
        renderPeriod();
        renderMonthly();
        renderRanking();
        status.textContent = '공유 저장소에 연결하는 중입니다.';
        try {
            const auth = firebase.auth();
            if (!auth.currentUser) await auth.signInAnonymously();
            collection = firebase.firestore().collection('roadmap');
            importInput.disabled = false;
            await refresh();
        } catch (error) {
            status.textContent = '공유 저장소에 연결하지 못했습니다. ' + describeError(error);
        }
    }

    connect();
})();
