(questions => {
    const clean = value => (value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const own = (q, selector) => [...q.querySelectorAll(selector)].filter(element => element.closest('.form-ques') === q);
    return questions.map((q, index) => {
      const id = own(q, 'input[type=hidden][name^="id"]')[0]?.value || `index-${index + 1}`;
      const heading = own(q, 'h5')[0];
      const headingCopy = heading ? heading.cloneNode(true) : null;
      const resultNode = headingCopy ? [...headingCopy.querySelectorAll('span[style*="background"]')].find(span => /ĐÚNG|SAI/.test(span.textContent.normalize('NFC'))) : null;
      const resultText = resultNode?.textContent.normalize('NFC') || '';
      const result = resultText.includes('ĐÚNG') ? 'ĐÚNG' : resultText.includes('SAI') ? 'SAI' : '?';
      headingCopy?.querySelectorAll('.exam, span[style*="background"]').forEach(element => element.remove());
      const choices = own(q, 'label.container').map(label => {
        const input = label.querySelector('input');
        return { noi_dung: clean(label.textContent), da_chon: !!input?.checked };
      });
      const textAnswers = own(q, 'input[type=text], textarea').map(input => input.value);
      const selected = own(q, 'select').map(select => clean(select.options[select.selectedIndex]?.text));
      const tables = own(q, 'table').map(table => clean(table.innerText));
      const ordering = own(q, 'ul.sortable li').map(item => clean(item.innerText || item.textContent));
      const images = own(q, 'img').map(image => image.src);
      return { thu_tu: index + 1, id, cau_hoi: clean(headingCopy?.textContent || ''), ket_qua: result, hinh: images, lua_chon: choices, tra_loi_dien: textAnswers, tra_loi_chon: selected, thu_tu_muc: ordering, bang: tables };
    });
  })([...document.querySelectorAll('.form-ques')])