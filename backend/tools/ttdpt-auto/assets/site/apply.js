(rows => {
    const normText = value => (value || '').normalize('NFC').toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
    const forms = [...document.querySelectorAll('.form-ques')];
    for (const row of rows) {
      const form = forms.find(q => [...q.querySelectorAll('input[type=hidden][name^="id"]')].some(input => input.value === String(row.id)));
      if (!form) continue;
      const own = selector => [...form.querySelectorAll(selector)].filter(element => element.closest('.form-ques') === form);
      if (row.kind === 'fill_blank') {
        const input = own('input[type=text], textarea')[0];
        if (input) { input.value = String(row.value || ''); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }
      } else if (row.kind === 'choice') {
        const selected = (row.selected || []).map(normText);
        const inputs = own('input[type=radio], input[type=checkbox]');
        const labels = inputs.map(input => {
          const label = input.closest('label') || input.parentElement;
          return normText(label?.innerText || label?.textContent);
        });
        const wanted = new Set(selected.map(value => {
          if (!value) return '';
          if (labels.includes(value)) return value;
          const candidates = labels.filter(label => label && (label.includes(value) || value.includes(label)));
          return candidates.length === 1 ? candidates[0] : '';
        }).filter(Boolean));
        for (const [index, input] of inputs.entries()) {
          input.checked = wanted.has(labels[index]);
          input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else if (row.kind === 'matching') {
        const selects = own('select');
        (row.selects || []).forEach((label, index) => {
          const select = selects[index]; if (!select) return;
          const option = [...select.options].find(item => normText(item.textContent) === normText(label)) || [...select.options].find(item => item.value === String(label));
          if (option) { select.value = option.value; select.dispatchEvent(new Event('input', { bubbles: true })); select.dispatchEvent(new Event('change', { bubbles: true })); }
        });
      } else if (row.kind === 'ordering') {
        const list = own('ul.sortable')[0]; if (!list) continue;
        const remaining = [...list.children];
        for (const desired of row.order || []) {
          const target = normText(desired);
          const item = remaining.find(node => { const actual = normText(node.innerText || node.textContent); return actual === target || actual.includes(target) || target.includes(actual); });
          if (item) { list.appendChild(item); remaining.splice(remaining.indexOf(item), 1); }
        }
        if (remaining.length === 0) {
          for (const position of list.querySelectorAll('input.sequences_quiz')) {
            position.checked = true;
            position.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
      }
    }
  })
