(() => {
  const cards = [...document.querySelectorAll('.learning-bit-box')];
  if (!cards.length) return false;
  const topics = [];
  for (const card of cards) {
    if (card.hidden || getComputedStyle(card).display === 'none') continue;
    const name = card.querySelector('h2,h3,h4,h5,h6')?.textContent.trim();
    const link = [...card.querySelectorAll('a[href]')].find(anchor => {
      const url = new URL(anchor.href);
      return url.origin === location.origin &&
        /^luyện\s+tập(?:\s+lại)?$/i.test(anchor.textContent.trim().replace(/\s+/g, ' ')) &&
        url.searchParams.has('id_learning_bit_khoa_hoc') &&
        !/question_feedback|lichsu_causai/i.test(url.pathname);
    });
    if (!name || !link) continue;
    const url = new URL(link.href);
    const threshold = card.innerText.match(/Tỷ lệ đạt\s*:\s*(\d+(?:[.,]\d+)?)\s*%/i);
    let passed = null;
    for (const img of card.querySelectorAll('img')) {
      const alt = (img.alt || '').toLocaleLowerCase('vi').trim();
      const name = new URL(img.src).pathname.split('/').pop().toLowerCase();
      if (alt === 'đã đạt' || name === 'passicon.png') passed = true;
      if (alt === 'chưa đạt' || /^(?:fail|notpass|nopass|unpass)[a-z]*\.(?:png|svg|jpg)$/.test(name)) passed = false;
    }
    if (passed === null && /^luyện\s+tập$/i.test(link.textContent.trim())) passed = false;
    topics.push({
      id: url.searchParams.get('id_learning_bit_khoa_hoc'),
      name,
      url: url.href,
      passed,
      threshold: threshold ? Number(threshold[1].replace(',', '.')) : null,
    });
  }
  return topics;
})()
