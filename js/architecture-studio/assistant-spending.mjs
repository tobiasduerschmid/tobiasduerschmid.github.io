import { charge, modelPrice, prices } from './assistant-prices.mjs';
import { DEFAULT_MODELS, InterruptedReply } from './assistant-provider.mjs';

const key = 'architecture-studio-spending';
const unit = 1e9;
const empty = () => ({ cost: 0, messages: 0, missing: 0 });
const freeRoute = (provider, model) => provider === 'openrouter' && model === DEFAULT_MODELS.free;
const money = n => n > 0 && n < 100000 ? '<$0.0001' : '$' + (n / unit).toFixed(4);
function describe(label, row, showAverage = true) {
  if (row.missing && !row.cost) return label + ' unavailable (' + row.missing + ' unpriced)';
  const average = showAverage && row.messages ? ' · ' + money(row.cost / row.messages) + '/message' : '';
  const missing = row.missing ? ' · incomplete (' + row.missing + ' unpriced)' : '';
  return label + ' ' + money(row.cost) + average + missing;
}
function budget(label, row) {
  if (!row.limit) return '';
  const used = row.cost / row.limit;
  const warning = [100, 90, 75].find(n => used * 100 >= n);
  return label + (warning ? ' reached ' + warning + '%' : '') + ' · ' +
    money(Math.max(0, row.limit - row.cost)) + ' left' + (row.missing ? ' (incomplete)' : '');
}

export function mountSpending(find, title, refresh) {
  const form = find('budgets');
  const status = find('budget-status');
  const warning = find('budget-warning');
  const session = empty();
  let ledger = { total: empty(), projects: [] };
  let local = false;
  function read() {
    if (local) return;
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (data?.total && Array.isArray(data.projects)) ledger = data;
    } catch { local = true; }
  }
  read();
  // Identifiers never leave the browser. Keep the editor usable on non-secure previews.
  const projectId = () => crypto.randomUUID?.() ?? String(crypto.getRandomValues(new Uint32Array(4)));
  let id = ledger.active ?? projectId();
  const project = () => ledger.projects.find(row => row.id === id) ?? empty();
  function update(change) {
    function save() {
      read();
      change();
      if (!local) {
        try { localStorage.setItem(key, JSON.stringify(ledger)); }
        catch { local = true; }
      }
      refresh();
    }
    return navigator.locks ? navigator.locks.request(key, save) : save();
  }
  function ensureProject(which, name) {
    let row = ledger.projects.find(item => item.id === which);
    if (!row) {
      row = { ...empty(), id: which, name };
      ledger.projects.push(row);
    }
    if (!ledger.active) ledger.active = which;
    return row;
  }

  function render() {
    const row = project();
    const limits = [budget('Project', row), budget('All projects', ledger.total)].filter(Boolean);
    const notices = [row, ledger.total].flatMap((item, i) =>
      item.limit && item.cost >= item.limit * 0.75 ? [budget(i ? 'All projects' : 'Project', item)] : []);
    if (local) notices.push('Spending is available in this tab only.');
    warning.hidden = !notices.length;
    warning.textContent = notices.join(' · ');
    find('spending-summary').textContent = [describe('Project', row), describe('All projects', ledger.total),
      describe('Tab', session), ...limits].join(' · ');
    const list = find('project-costs');
    list.replaceChildren(...ledger.projects.map((item, index) => {
      const li = list.ownerDocument.createElement('li');
      li.textContent = describe((index + 1) + '. ' + item.name + (item.id === id ? ' (current)' : ''), item);
      return li;
    }));
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const which = id;
    const name = title();
    const { projectBudget, totalBudget, stop } = form.elements;
    await update(() => {
      ensureProject(which, name).limit = Math.round(Number(projectBudget.value) * unit);
      ledger.total.limit = Math.round(Number(totalBudget.value) * unit);
      ledger.stop = stop.checked;
    });
    status.textContent = local ? 'Budgets set for this tab only.' : 'Budgets saved.';
  });
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    if (!event.newValue) ledger = { total: empty(), projects: [] };
    read();
    refresh();
  });

  function newChat() {
    const chat = empty();

    return {
      summary() {
        return [describe('Chat', chat), describe('Project', project()), describe('All projects', ledger.total)]
          .join('\n');
      },
      begin() {
        const which = id;
        const name = title();
        const turn = empty();
        let receipt;
        let pending = 0;
        function display() {
          if (!receipt) return;
          receipt.textContent = pending ? 'Estimating cost…' : describe('Estimated', turn, false);
        }
        return {
          attach(node) { receipt = node; display(); },
          async before(provider, model) {
            read();
            const row = ledger.projects.find(item => item.id === which);
            if (!ledger.stop || !(row?.limit || ledger.total.limit)) {
              if (!freeRoute(provider, model)) void prices();
              return;
            }
            if ([row, ledger.total].some(item => item?.limit && item.cost >= item.limit)) {
              throw new InterruptedReply('Spending limit reached. Adjust your budgets in ThinkMate options.');
            }
            if (freeRoute(provider, model)) return;
            const incomplete = [row, ledger.total].some(item => item?.limit && item.missing);
            const price = modelPrice(await prices(), provider, model);
            if (incomplete || charge(price, { input: 1, output: 1 }) === undefined) {
              throw new InterruptedReply('Cannot verify spending. Check pricing or adjust budget stopping in ThinkMate options.');
            }
          },
          record(provider, model, usage) {
            pending++;
            display();
            const apply = async () => {
              const amount = freeRoute(provider, model)
                ? charge(undefined, usage) ?? 0 : charge(modelPrice(await prices(), provider, model), usage);
              await update(() => {
                const first = !turn.messages;
                for (const row of [turn, chat, session, ensureProject(which, name), ledger.total]) {
                  if (first) row.messages++;
                  if (amount === undefined) row.missing++;
                  else row.cost += amount;
                }
                pending--;
                display();
              });
            };
            const done = apply();
            if (ledger.stop) return done;
          },
        };
      },
    };
  }
  return {
    newChat, render,
    open() {
      read();
      const { projectBudget, totalBudget, stop } = form.elements;
      projectBudget.value = project().limit / unit || '';
      totalBudget.value = ledger.total.limit / unit || '';
      stop.checked = Boolean(ledger.stop);
      status.textContent = '';
      render();
    },
    replace() {
      id = projectId();
      const next = id;
      if (ledger.active) void update(() => { ledger.active = next; });
    },
  };
}
