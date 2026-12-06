(questions => {
    const clean = value => (value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const own = (q, selector) => [...q.querySelectorAll(selector)].filter(element => element.closest('.form-ques') === q);
    return questions.map((q, index) => {
      const hidden = own(q, 'input[type=hidden][name^="id"]')[0];
      const heading = own(q, 'h5')[0];
      const title = heading ? heading.cloneNode(true) : null;
      if (title) title.querySelectorAll('.exam, span[style*="background"]').forEach(element => element.remove());
      const selects = own(q, 'select').map((select, selectIndex) => {
        const holder = select.parentElement;
        const row = holder?.querySelector('button')?.innerText.trim() || holder?.previousElementSibling?.innerText.trim() || String(selectIndex + 1);
        return { row, name: select.name, options: [...select.options].filter(option => option.value !== '').map(option => ({ label: clean(option.textContent), value: option.value })) };
      });
      const options = own(q, 'input[type=radio], input[type=checkbox]').map(input => {
        const label = input.closest('label') || input.parentElement;
        return { text: clean(label?.innerText || label?.textContent), value: input.value, type: input.type };
      }).filter(option => option.text);
      const items = own(q, 'ul.sortable li').map(item => clean(item.innerText || item.textContent));
      const matchRows = own(q, 'table tr').map(row => [...row.querySelectorAll('td')].map(cell => clean(cell.innerText || cell.textContent))).filter(cells => cells.length >= 2).map(cells => ({ left: cells[0], right: cells[1] }));
      const blanks = own(q, 'input[type=text], textarea').map(input => ({ name: input.name, value: input.value, placeholder: input.placeholder }));
      const images = own(q, 'img').map(image => ({ url: image.src, alt: image.alt || '' }));
      let kind = items.length ? 'ordering' : selects.length ? 'matching' : blanks.length ? 'fill_blank' : options.length ? 'choice' : 'unknown';
      return { index: index + 1, id: hidden?.value || `index-${index + 1}`, kind, prompt: clean(title?.innerText || title?.textContent), text: clean(q.innerText), options, selects, matchRows, items, blanks, images };
    });
  })([...document.querySelectorAll('.form-ques')])