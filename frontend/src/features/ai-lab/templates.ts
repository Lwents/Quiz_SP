import type { AiNotebook, NotebookCell, NotebookTemplate } from './types';

export const AI_NOTEBOOK_TEMPLATES: NotebookTemplate[] = [
  {
    id: 'co2-linear-regression',
    weekLabel: 'Tuần 1',
    title: 'Hồi quy tuyến tính & bài toán CO₂',
    summary: 'Đọc dữ liệu co2_emissions.csv, ước lượng đường hồi quy y = w·x + b bằng phương pháp bình phương tối thiểu và vẽ đồ thị.',
    topicKeywords: ['tuần 1', 'hồi quy', 'co2', 'co₂', 'hiểu dữ liệu'],
    cells: [
      {
        kind: 'markdown',
        source: `# Tuần 1: Hồi quy tuyến tính (Linear Regression) — Bài toán phát thải CO₂\n\nMục tiêu: Dự đoán lượng khí thải $CO_2$ ($y$) dựa vào dung tích động cơ ($x$) từ tệp dữ liệu có sẵn \`co2_emissions.csv\` bằng mô hình:\n\n$$\\hat{y} = w \\cdot x + b$$\n\nNhấn **Shift + Enter** (hoặc nút ▶ bên trái từng ô) để chạy Python trực tiếp trên trình duyệt!`,
      },
      {
        kind: 'code',
        source: `import csv\nimport numpy as np\nimport matplotlib.pyplot as plt\n\n# 1. Đọc dữ liệu từ tệp có sẵn trong /workspace\nengine_size, co2 = [], []\nwith open('co2_emissions.csv', encoding='utf-8') as f:\n    for row in csv.DictReader(f):\n        engine_size.append(float(row['engine_size']))\n        co2.append(float(row['co2_emissions']))\n\nX = np.array(engine_size)\ny = np.array(co2)\nprint(f"Số mẫu: {len(X)} | Dung tích TB: {X.mean():.2f}L | CO2 TB: {y.mean():.1f} g/km")`,
      },
      {
        kind: 'code',
        source: `# 2. Nghiệm giải tích OLS (Ordinary Least Squares)\nx_mean, y_mean = X.mean(), y.mean()\nw = np.sum((X - x_mean) * (y - y_mean)) / np.sum((X - x_mean) ** 2)\nb = y_mean - w * x_mean\n\ny_pred = w * X + b\nmse = np.mean((y - y_pred) ** 2)\nr2 = 1 - np.sum((y - y_pred) ** 2) / np.sum((y - y_mean) ** 2)\n\nprint(f"Phương trình hồi quy: y = {w:.2f} * x + {b:.2f}")\nprint(f"MSE = {mse:.2f} | R² = {r2:.4f}")\nprint(f"Dự đoán xe động cơ 2.8L -> {w * 2.8 + b:.1f} g CO2/km")`,
      },
      {
        kind: 'code',
        source: `# 3. Vẽ đồ thị phân tán & đường hồi quy\nplt.figure(figsize=(7, 4.2))\nplt.scatter(X, y, color='#2563eb', s=55, label='Dữ liệu thực tế', zorder=3)\nplt.plot(X, y_pred, color='#e11d48', linewidth=2.5, label=f'y = {w:.1f}x + {b:.1f} (R²={r2:.3f})')\nplt.title('Hồi quy tuyến tính: Dung tích động cơ vs Phát thải CO2')\nplt.xlabel('Dung tích động cơ (L)')\nplt.ylabel('Phát thải CO2 (g/km)')\nplt.grid(True, alpha=0.25)\nplt.legend()\nplt.show()`,
      },
    ],
  },
  {
    id: 'gradient-descent',
    weekLabel: 'Tuần 2',
    title: 'Gradient Descent trực quan',
    summary: 'Cài đặt thuật toán hạ gradient từ đầu bằng NumPy, theo dõi hàm mất mát giảm qua từng epoch và thử thay đổi learning rate.',
    topicKeywords: ['tuần 2', 'gradient', 'descent', 'đạo hàm'],
    cells: [
      {
        kind: 'markdown',
        source: `# Tuần 2: Thuật toán Gradient Descent\n\nCập nhật tham số ngược hướng đạo hàm với tốc độ học $\\eta$:\n\n$$w \\leftarrow w - \\eta \\frac{\\partial L}{\\partial w}, \\qquad b \\leftarrow b - \\eta \\frac{\\partial L}{\\partial b}$$\n\nThử thay đổi \`lr = 0.05\` (hoặc \`0.005\`, \`0.2\`) để quan sát tốc độ hội tụ!`,
      },
      {
        kind: 'code',
        source: `import numpy as np\nimport matplotlib.pyplot as plt\n\n# Tối thiểu hóa hàm f(x) = (x - 3)^2 + 2 bằng Gradient Descent\ndef f(x): return (x - 3) ** 2 + 2\ndef df(x): return 2 * (x - 3)\n\nx = -4.0\nlr = 0.15\nhistory = [x]\nfor step in range(20):\n    x = x - lr * df(x)\n    history.append(x)\n\nprint(f"Sau 20 bước: x = {x:.6f}, f(x) = {f(x):.6f} (đích: x = 3.0, f = 2.0)")\n\nxs = np.linspace(-5, 7, 200)\nhist = np.array(history)\nplt.figure(figsize=(7, 4))\nplt.plot(xs, f(xs), color='#334155', linewidth=2, label='f(x) = (x - 3)² + 2')\nplt.plot(hist, f(hist), 'o-', color='#ea580c', markersize=5, label=f'Quỹ đạo GD (lr={lr})')\nplt.scatter([3], [2], color='#16a34a', s=90, zorder=5, label='Cực tiểu toàn cục (3, 2)')\nplt.title('Quỹ đạo hội tụ của Gradient Descent')\nplt.xlabel('x')\nplt.ylabel('f(x)')\nplt.grid(True, alpha=0.25)\nplt.legend()\nplt.show()`,
      },
    ],
  },
  {
    id: 'perceptron',
    weekLabel: 'Tuần 3',
    title: 'Phân loại bằng Perceptron',
    summary: 'Huấn luyện bộ phân loại tuyến tính Perceptron trên dữ liệu 2 chiều và vẽ đường biên quyết định.',
    topicKeywords: ['tuần 3', 'perceptron'],
    cells: [
      {
        kind: 'markdown',
        source: `# Tuần 3: Thuật toán Perceptron\n\nPerceptron cập nhật trọng số mỗi khi phân loại sai điểm $(x_i, y_i)$ với $y_i \\in \\{-1, +1\\}$:\n\n$$w \\leftarrow w + \\eta \\cdot y_i x_i, \\qquad b \\leftarrow b + \\eta \\cdot y_i$$`,
      },
      {
        kind: 'code',
        source: `import numpy as np\nimport matplotlib.pyplot as plt\n\nnp.random.seed(42)\nX_pos = np.random.randn(25, 2) + np.array([2.2, 2.0])\nX_neg = np.random.randn(25, 2) + np.array([-2.0, -1.8])\nX = np.vstack([X_pos, X_neg])\ny = np.array([1]*25 + [-1]*25)\n\nw = np.zeros(2)\nb = 0.0\nlr = 0.1\n\nfor epoch in range(25):\n    errors = 0\n    for xi, yi in zip(X, y):\n        if yi * (np.dot(w, xi) + b) <= 0:\n            w += lr * yi * xi\n            b += lr * yi\n            errors += 1\n    if errors == 0:\n        print(f"Hội tụ hoàn toàn sau epoch {epoch + 1}!")\n        break\n\nprint(f"Trọng số học được: w = [{w[0]:.3f}, {w[1]:.3f}], b = {b:.3f}")\n\nplt.figure(figsize=(6.8, 4.4))\nplt.scatter(X_pos[:,0], X_pos[:,1], c='#2563eb', label='Lớp +1', s=45)\nplt.scatter(X_neg[:,0], X_neg[:,1], c='#dc2626', marker='s', label='Lớp -1', s=45)\nx1_line = np.linspace(-5, 5, 100)\nx2_line = -(w[0] * x1_line + b) / (w[1] + 1e-9)\nplt.plot(x1_line, x2_line, '--', color='#0f172a', linewidth=2, label='Ranh giới quyết định')\nplt.ylim(-5, 5)\nplt.title('Phân loại 2 lớp bằng Perceptron')\nplt.grid(True, alpha=0.25)\nplt.legend()\nplt.show()`,
      },
    ],
  },
  {
    id: 'logistic-regression',
    weekLabel: 'Chương 5',
    title: 'Logistic Regression & Hàm Sigmoid',
    summary: 'Cài đặt Logistic Regression tối ưu Binary Cross-Entropy và trực quan hóa xác suất dự đoán.',
    topicKeywords: ['logistic', 'sigmoid'],
    cells: [
      {
        kind: 'markdown',
        source: `# Logistic Regression & Hàm Sigmoid\n\nHàm Sigmoid ánh xạ đầu ra tuyến tính $z = w^T x + b$ sang xác suất trong khoảng $(0, 1)$:\n\n$$\\sigma(z) = \\frac{1}{1 + e^{-z}}$$`,
      },
      {
        kind: 'code',
        source: `import numpy as np\nimport matplotlib.pyplot as plt\n\ndef sigmoid(z):\n    return 1 / (1 + np.exp(-z))\n\n# Số giờ ôn tập vs Kết quả Đạt (1) / Trượt (0)\nhours = np.array([0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0])\npassed = np.array([0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 1])\n\nw, b, lr = 0.0, 0.0, 0.2\nlosses = []\nfor _ in range(400):\n    p = sigmoid(w * hours + b)\n    loss = -np.mean(passed * np.log(p + 1e-9) + (1 - passed) * np.log(1 - p + 1e-9))\n    losses.append(loss)\n    w -= lr * np.mean((p - passed) * hours)\n    b -= lr * np.mean(p - passed)\n\nprint(f"w = {w:.3f}, b = {b:.3f} | Ngưỡng 50%: {-b/w:.2f} giờ ôn tập")\n\nfig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.5, 3.6))\nxs = np.linspace(0, 6.5, 200)\nax1.scatter(hours, passed, color='#2563eb', s=50, label='Thực tế')\nax1.plot(xs, sigmoid(w * xs + b), color='#e11d48', linewidth=2.5, label='P(Đạt | giờ)')\nax1.axhline(0.5, color='#64748b', linestyle=':', label='Ngưỡng 0.5')\nax1.set_title('Đường cong Logistic Regression')\nax1.set_xlabel('Giờ ôn tập'); ax1.set_ylabel('Xác suất Đạt')\nax1.grid(True, alpha=0.25); ax1.legend()\n\nax2.plot(losses, color='#059669', linewidth=2)\nax2.set_title('Hàm mất mát Binary Cross-Entropy')\nax2.set_xlabel('Epoch'); ax2.set_ylabel('Loss')\nax2.grid(True, alpha=0.25)\nplt.tight_layout()\nplt.show()`,
      },
    ],
  },
  {
    id: 'search-astar',
    weekLabel: 'Chương 7',
    title: 'Tìm kiếm BFS, DFS & A* trên mê cung',
    summary: 'So sánh số nút mở rộng giữa BFS và A* (heuristic Manhattan) trên lưới mê cung và vẽ bản đồ đường đi ngắn nhất.',
    topicKeywords: ['tìm kiếm', 'chương 7', 'bfs', 'dfs', 'a*'],
    cells: [
      {
        kind: 'markdown',
        source: `# Chương 7: Tìm kiếm đường đi bằng BFS & A*\n\nThuật toán **A\\*** chọn mở rộng nút có giá trị $f(n) = g(n) + h(n)$ nhỏ nhất, trong đó $h(n) = |x - x_{goal}| + |y - y_{goal}|$ là khoảng cách **Manhattan** (heuristic chấp nhận được trên lưới 4 hướng).`,
      },
      {
        kind: 'code',
        source: `import heapq\nfrom collections import deque\nimport numpy as np\nimport matplotlib.pyplot as plt\n\ngrid = np.array([\n    [0,0,0,0,1,0,0,0],\n    [0,1,1,0,1,0,1,0],\n    [0,0,0,0,0,0,1,0],\n    [1,1,1,0,1,1,1,0],\n    [0,0,0,0,0,0,0,0],\n    [0,1,1,1,1,1,0,0],\n])\nstart, goal = (0, 0), (5, 7)\n\ndef neighbors(r, c):\n    for dr, dc in [(-1,0),(1,0),(0,-1),(0,1)]:\n        nr, nc = r + dr, c + dc\n        if 0 <= nr < grid.shape[0] and 0 <= nc < grid.shape[1] and grid[nr, nc] == 0:\n            yield (nr, nc)\n\ndef run_astar():\n    h = lambda p: abs(p[0]-goal[0]) + abs(p[1]-goal[1])\n    pq = [(h(start), 0, start, [start])]\n    best = {start: 0}\n    expanded = 0\n    while pq:\n        _, g, cur, path = heapq.heappop(pq)\n        expanded += 1\n        if cur == goal:\n            return path, expanded\n        for nxt in neighbors(*cur):\n            ng = g + 1\n            if ng < best.get(nxt, 1e9):\n                best[nxt] = ng\n                heapq.heappush(pq, (ng + h(nxt), ng, nxt, path + [nxt]))\n    return [], expanded\n\ndef run_bfs():\n    q = deque([(start, [start])])\n    seen = {start}\n    expanded = 0\n    while q:\n        cur, path = q.popleft()\n        expanded += 1\n        if cur == goal:\n            return path, expanded\n        for nxt in neighbors(*cur):\n            if nxt not in seen:\n                seen.add(nxt)\n                q.append((nxt, path + [nxt]))\n    return [], expanded\n\npath_a, exp_a = run_astar()\npath_b, exp_b = run_bfs()\nprint(f"BFS: dài {len(path_b)-1} bước | mở rộng {exp_b} nút")\nprint(f"A* : dài {len(path_a)-1} bước | mở rộng {exp_a} nút (tiết kiệm {exp_b - exp_a} nút!)")\n\nvis = np.where(grid == 1, 0.15, 0.95)\nplt.figure(figsize=(6.4, 4.4))\nplt.imshow(vis, cmap='gray', vmin=0, vmax=1)\nrs, cs = zip(*path_a)\nplt.plot(cs, rs, '-o', color='#2563eb', linewidth=3, markersize=7, label='Đường đi A*')\nplt.scatter([start[1], goal[1]], [start[0], goal[0]], c=['#16a34a', '#dc2626'], s=130, zorder=5)\nplt.title(f'Mê cung: A* mở rộng {exp_a} nút vs BFS {exp_b} nút')\nplt.xticks(range(8)); plt.yticks(range(6))\nplt.grid(True, color='#cbd5e1', alpha=0.6)\nplt.legend()\nplt.show()`,
      },
    ],
  },
  {
    id: 'svm-pca',
    weekLabel: 'Chương 11 & 13',
    title: 'SVM & Giảm chiều PCA với Scikit-learn',
    summary: 'Huấn luyện mô hình Support Vector Machine (SVM) và trực quan hóa dữ liệu đa chiều bằng PCA 2D trên dữ liệu hoa Iris.',
    topicKeywords: ['svm', 'pca', 'tối ưu', 'nhiều chiều', 'chương 11', 'chương 13', 'chương 10'],
    cells: [
      {
        kind: 'markdown',
        source: `# Chương 11 & 13: SVM & PCA với Scikit-learn\n\n*Lưu ý: Lần chạy đầu sẽ tự động tải gói \`scikit-learn\` vào bộ nhớ trình duyệt (mất vài giây), các lần sau chạy tức thì!*`,
      },
      {
        kind: 'code',
        source: `import numpy as np\nimport matplotlib.pyplot as plt\nfrom sklearn.datasets import load_iris\nfrom sklearn.decomposition import PCA\nfrom sklearn.svm import SVC\nfrom sklearn.model_selection import train_test_split\nfrom sklearn.metrics import accuracy_score\n\niris = load_iris()\nX_pca = PCA(n_components=2).fit_transform(iris.data)\nX_tr, X_te, y_tr, y_te = train_test_split(X_pca, iris.target, test_size=0.3, random_state=42)\n\nclf = SVC(kernel='rbf', C=1.5)\nclf.fit(X_tr, y_tr)\nacc = accuracy_score(y_te, clf.predict(X_te))\nprint(f"Độ chính xác SVM (RBF) trên không gian PCA 2D: {acc*100:.2f}%")\n\n# Vẽ vùng quyết định\nx_min, x_max = X_pca[:, 0].min() - 0.8, X_pca[:, 0].max() + 0.8\ny_min, y_max = X_pca[:, 1].min() - 0.8, X_pca[:, 1].max() + 0.8\nxx, yy = np.meshgrid(np.linspace(x_min, x_max, 180), np.linspace(y_min, y_max, 180))\nZ = clf.predict(np.c_[xx.ravel(), yy.ravel()]).reshape(xx.shape)\n\nplt.figure(figsize=(7, 4.5))\nplt.contourf(xx, yy, Z, alpha=0.25, cmap='viridis')\nfor idx, name in enumerate(iris.target_names):\n    pts = X_pca[iris.target == idx]\n    plt.scatter(pts[:, 0], pts[:, 1], label=name, s=36, edgecolor='white', linewidth=0.6)\nplt.title(f'PCA 2D + SVM (RBF) trên tập Iris — Accuracy = {acc*100:.1f}%')\nplt.xlabel('Thành phần chính 1 (PC1)'); plt.ylabel('Thành phần chính 2 (PC2)')\nplt.legend(); plt.grid(True, alpha=0.2)\nplt.show()`,
      },
    ],
  },
  {
    id: 'bayes-metrics',
    weekLabel: 'Chương 14',
    title: 'Naive Bayes & Ma trận nhầm lẫn (Confusion Matrix)',
    summary: 'Tính Precision, Recall, F1-score và vẽ Confusion Matrix cho bộ phân loại Gaussian Naive Bayes.',
    topicKeywords: ['bayes', 'xác suất', 'chương 14', 'phân loại'],
    cells: [
      {
        kind: 'markdown',
        source: `# Chương 14: Naive Bayes & Đọc kết quả phân loại\n\nĐánh giá mô hình phân loại qua **Confusion Matrix**, **Precision**, **Recall** và **F1-score**:\n\n$$F_1 = \\frac{2 \\cdot \\text{Precision} \\cdot \\text{Recall}}{\\text{Precision} + \\text{Recall}}$$`,
      },
      {
        kind: 'code',
        source: `import numpy as np\nimport matplotlib.pyplot as plt\nfrom sklearn.datasets import load_wine\nfrom sklearn.model_selection import train_test_split\nfrom sklearn.naive_bayes import GaussianNB\nfrom sklearn.metrics import confusion_matrix, classification_report\n\ndata = load_wine()\nX_tr, X_te, y_tr, y_te = train_test_split(data.data, data.target, test_size=0.3, random_state=7)\nmodel = GaussianNB().fit(X_tr, y_tr)\ny_pred = model.predict(X_te)\n\nprint(classification_report(y_te, y_pred, target_names=data.target_names))\n\ncm = confusion_matrix(y_te, y_pred)\nplt.figure(figsize=(5.2, 4.2))\nplt.imshow(cm, cmap='Blues')\nfor i in range(cm.shape[0]):\n    for j in range(cm.shape[1]):\n        plt.text(j, i, str(cm[i, j]), ha='center', va='center',\n                 color='white' if cm[i, j] > cm.max()/2 else '#0f172a', fontsize=13, fontweight='bold')\nplt.xticks(range(3), data.target_names); plt.yticks(range(3), data.target_names)\nplt.xlabel('Dự đoán'); plt.ylabel('Thực tế')\nplt.title('Confusion Matrix — Gaussian Naive Bayes')\nplt.colorbar()\nplt.show()`,
      },
    ],
  },
  {
    id: 'neural-net-mlp',
    weekLabel: 'Chương 15',
    title: 'Mạng nơ-ron (MLP) giải bài toán XOR bằng NumPy',
    summary: 'Tự xây dựng mạng nơ-ron 2 lớp với Lan truyền ngược (Backpropagation) giải bài toán phi tuyến XOR và vẽ bề mặt quyết định.',
    topicKeywords: ['deep learning', 'cnn', 'chương 15', 'neural', 'mạng nơ-ron'],
    cells: [
      {
        kind: 'markdown',
        source: `# Chương 15: Mạng nơ-ron đa tầng (MLP) giải bài toán XOR\n\nPerceptron đơn tầng không thể giải bài toán **XOR** vì dữ liệu không tách tuyến tính. Chỉ cần 1 tầng ẩn với hàm kích hoạt phi tuyến (tanh / ReLU) + **Backpropagation**, mạng MLP học hoàn hảo bài toán này!`,
      },
      {
        kind: 'code',
        source: `import numpy as np\nimport matplotlib.pyplot as plt\n\nnp.random.seed(0)\nX = np.array([[0,0],[0,1],[1,0],[1,1]], dtype=float)\ny = np.array([[0],[1],[1],[0]], dtype=float)\n\nW1 = np.random.randn(2, 6) * 0.8\nb1 = np.zeros((1, 6))\nW2 = np.random.randn(6, 1) * 0.8\nb2 = np.zeros((1, 1))\n\nsigmoid = lambda z: 1 / (1 + np.exp(-z))\nlr = 0.3\nlosses = []\n\nfor epoch in range(2500):\n    h = np.tanh(X @ W1 + b1)\n    out = sigmoid(h @ W2 + b2)\n    loss = np.mean((out - y) ** 2)\n    losses.append(loss)\n    d_out = (out - y) * out * (1 - out)\n    d_h = (d_out @ W2.T) * (1 - h ** 2)\n    W2 -= lr * (h.T @ d_out)\n    b2 -= lr * np.sum(d_out, axis=0, keepdims=True)\n    W1 -= lr * (X.T @ d_h)\n    b1 -= lr * np.sum(d_h, axis=0, keepdims=True)\n\nfor xi, yi, pi in zip(X, y, out):\n    print(f"XOR({int(xi[0])}, {int(xi[1])}) -> dự đoán: {pi[0]:.4f} (đích: {int(yi[0])})")\n\ng = np.linspace(-0.3, 1.3, 120)\nxx, yy = np.meshgrid(g, g)\npts = np.c_[xx.ravel(), yy.ravel()]\nzz = sigmoid(np.tanh(pts @ W1 + b1) @ W2 + b2).reshape(xx.shape)\n\nfig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.4, 3.8))\ncf = ax1.contourf(xx, yy, zz, levels=20, cmap='RdBu_r', alpha=0.85)\nax1.scatter(X[:,0], X[:,1], c=y.ravel(), cmap='RdBu_r', edgecolor='black', s=110, linewidth=1.5)\nax1.set_title('Bề mặt quyết định MLP cho XOR')\nplt.colorbar(cf, ax=ax1)\nax2.plot(losses, color='#7c3aed', linewidth=2)\nax2.set_title('MSE Loss qua 2500 epoch')\nax2.set_xlabel('Epoch'); ax2.grid(True, alpha=0.25)\nplt.tight_layout()\nplt.show()`,
      },
    ],
  },
];

function makeCellId(): string {
  return `c_${Math.random().toString(36).slice(2, 10)}`;
}

export function notebookFromTemplate(tpl: NotebookTemplate): AiNotebook {
  return {
    id: `nb_${tpl.id}_${Date.now().toString(36)}`,
    templateId: tpl.id,
    title: `${tpl.title}.ipynb`,
    description: tpl.summary,
    updatedAt: new Date().toISOString(),
    cells: tpl.cells.map((c): NotebookCell => ({
      id: makeCellId(),
      kind: c.kind,
      source: c.source,
      outputs: [],
      executionCount: null,
      status: 'idle',
    })),
  };
}

export function createBlankNotebook(index = 1): AiNotebook {
  return {
    id: `nb_blank_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: `Untitled_${index}.ipynb`,
    updatedAt: new Date().toISOString(),
    cells: [
      {
        id: makeCellId(),
        kind: 'markdown',
        source: '# Notebook thực hành Trí tuệ nhân tạo\nViết mã Python, dùng `numpy`, `matplotlib`, `pandas`, `scikit-learn` trực tiếp ngay tại đây.',
        outputs: [],
        executionCount: null,
        status: 'idle',
      },
      {
        id: makeCellId(),
        kind: 'code',
        source: `import sys\nimport numpy as np\n\nprint("Python:", sys.version.split()[0])\nprint("NumPy :", np.__version__)\narr = np.arange(1, 6)\narr ** 2`,
        outputs: [],
        executionCount: null,
        status: 'idle',
      },
    ],
  };
}

export function matchTemplateForTopic(topicName?: string): NotebookTemplate {
  const norm = (topicName || '').normalize('NFC').toLowerCase();
  if (norm) {
    const hit = AI_NOTEBOOK_TEMPLATES.find((tpl) => tpl.topicKeywords.some((kw) => norm.includes(kw)));
    if (hit) return hit;
  }
  return AI_NOTEBOOK_TEMPLATES[0];
}
