const { Plugin, MarkdownView, Modal, Notice } = require("obsidian");

const MONTH_NAMES = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

class GoalModal extends Modal {
  constructor(app, existingGoal, onSave, onDelete = null) {
    super(app);
    this.isEdit = Boolean(existingGoal);
    this.onSave = onSave;
    this.onDelete = onDelete;

    this.data = existingGoal
      ? {
          title: existingGoal.title,
          period: existingGoal.period || "Весь год",
          type: existingGoal.type || "ведущая",
          status: existingGoal.status || "активная",
          equity: existingGoal.equity !== undefined ? existingGoal.equity : 100,
          criteria: existingGoal.criteria || "",
          subtasks: existingGoal.tasks.map((t) => ({
            done: t.done,
            text: t.text,
            doneDate: t.doneDate || "",
          })),
          doneSummary: existingGoal.doneSummary || "",
          analysis: existingGoal.analysis || "",
        }
      : {
          title: "",
          period: "Весь год",
          type: "ведущая",
          status: "активная",
          equity: 100,
          criteria: "",
          subtasks: [{ done: false, text: "", doneDate: "" }],
          doneSummary: "",
          analysis: "",
        };
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    contentEl.empty();
    modalEl.addClass("agt-modal-window");
    contentEl.addClass("agt-modal-content");

    contentEl.createEl("h2", {
      cls: "agt-modal-heading",
      text: this.isEdit ? "Редактировать цель" : "Новая цель",
    });

    const createField = (labelText) => {
      const group = contentEl.createDiv({ cls: "agt-form-group" });
      group.createEl("label", { cls: "agt-form-label", text: labelText });
      return group;
    };

    const titleGroup = createField("Название цели");
    const titleInput = titleGroup.createEl("input", {
      type: "text",
      cls: "agt-form-input",
      value: this.data.title,
      placeholder: "Например: Запустить собственный пет-проект",
    });
    titleInput.oninput = () => (this.data.title = titleInput.value);

    const periodGroup = createField("Срок достижения");
    const periodInput = periodGroup.createEl("input", {
      type: "text",
      cls: "agt-form-input",
      value: this.data.period,
      placeholder: "Например: Январь — Июнь 2027 (Q1–Q2)",
    });
    periodInput.oninput = () => (this.data.period = periodInput.value);

    const metaGrid = contentEl.createDiv({ cls: "agt-form-grid-3" });

    const typeGroup = metaGrid.createDiv({ cls: "agt-form-group" });
    typeGroup.createEl("label", { cls: "agt-form-label", text: "Тип цели" });
    const typeSelect = typeGroup.createEl("select", { cls: "agt-form-select" });
    [
      { val: "ведущая", label: "Ведущая" },
      { val: "поддерживающая", label: "Поддерживающая" },
    ].forEach((opt) => {
      const o = typeSelect.createEl("option", {
        value: opt.val,
        text: opt.label,
      });
      if (this.data.type === opt.val) o.selected = true;
    });
    typeSelect.onchange = () => (this.data.type = typeSelect.value);

    const statusGroup = metaGrid.createDiv({ cls: "agt-form-group" });
    statusGroup.createEl("label", { cls: "agt-form-label", text: "Статус" });
    const statusSelect = statusGroup.createEl("select", {
      cls: "agt-form-select",
    });
    [
      { val: "активная", label: "Активная" },
      { val: "выполнена", label: "Выполнена" },
      { val: "в архиве", label: "В архиве" },
    ].forEach((opt) => {
      const o = statusSelect.createEl("option", {
        value: opt.val,
        text: opt.label,
      });
      if (this.data.status === opt.val) o.selected = true;
    });
    statusSelect.onchange = () => (this.data.status = statusSelect.value);

    const equityGroup = metaGrid.createDiv({ cls: "agt-form-group" });
    equityGroup.createEl("label", {
      cls: "agt-form-label",
      text: "Пакет акций",
    });
    const equitySelect = equityGroup.createEl("select", {
      cls: "agt-form-select",
    });
    [0, 25, 50, 75, 100].forEach((pct) => {
      const o = equitySelect.createEl("option", {
        value: String(pct),
        text: `${pct}%`,
      });
      if (Number(this.data.equity) === pct) o.selected = true;
    });
    equitySelect.onchange = () =>
      (this.data.equity = Number(equitySelect.value));

    const criteriaGroup = createField("Критерии достижения");
    const criteriaArea = criteriaGroup.createEl("textarea", {
      cls: "agt-form-textarea",
      placeholder: "Как поймёшь, что цель достигнута?",
    });
    criteriaArea.value = this.data.criteria;
    criteriaArea.rows = 2;
    criteriaArea.oninput = () => (this.data.criteria = criteriaArea.value);

    const tasksSection = contentEl.createDiv({ cls: "agt-form-section" });
    tasksSection.createEl("div", {
      cls: "agt-form-section-title",
      text: "Подзадачи",
    });
    const listWrap = tasksSection.createDiv({ cls: "agt-modal-subtasks-list" });

    const getCurrentYearMonth = () => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    };

    const renderInputs = () => {
      listWrap.empty();
      this.data.subtasks.forEach((taskObj, idx) => {
        const row = listWrap.createDiv({ cls: "agt-modal-subtask-row" });

        const cb = row.createEl("input", {
          type: "checkbox",
          cls: "agt-modal-cb",
        });
        cb.checked = taskObj.done;
        cb.onchange = () => {
          this.data.subtasks[idx].done = cb.checked;
          if (cb.checked && !this.data.subtasks[idx].doneDate) {
            this.data.subtasks[idx].doneDate = getCurrentYearMonth();
          } else if (!cb.checked) {
            this.data.subtasks[idx].doneDate = "";
          }
        };

        const input = row.createEl("input", {
          type: "text",
          cls: "agt-form-input",
          value: taskObj.text,
          placeholder: `Задача ${idx + 1}`,
        });
        input.oninput = () => (this.data.subtasks[idx].text = input.value);

        const delBtn = row.createEl("button", {
          text: "✕",
          cls: "agt-modal-del-task-btn",
          attr: { title: "Удалить задачу" },
        });
        delBtn.onclick = () => {
          this.data.subtasks.splice(idx, 1);
          renderInputs();
        };
      });
    };
    renderInputs();

    const addTaskBtn = tasksSection.createEl("button", {
      text: "+ Добавить задачу",
      cls: "agt-modal-add-task-btn",
    });
    addTaskBtn.onclick = () => {
      this.data.subtasks.push({ done: false, text: "", doneDate: "" });
      renderInputs();
    };

    const summarySection = contentEl.createDiv({ cls: "agt-form-section" });
    summarySection.createEl("div", {
      cls: "agt-form-section-title",
      text: "Итоги и анализ",
    });

    const doneGroup = summarySection.createDiv({ cls: "agt-form-group" });
    doneGroup.createEl("label", {
      cls: "agt-form-label",
      text: "Что сделано за год",
    });
    const doneArea = doneGroup.createEl("textarea", {
      cls: "agt-form-textarea",
      placeholder: "Краткий итог проделанной работы...",
    });
    doneArea.value = this.data.doneSummary;
    doneArea.rows = 2;
    doneArea.oninput = () => (this.data.doneSummary = doneArea.value);

    const analysisGroup = summarySection.createDiv({ cls: "agt-form-group" });
    analysisGroup.createEl("label", { cls: "agt-form-label", text: "Анализ" });
    const analysisArea = analysisGroup.createEl("textarea", {
      cls: "agt-form-textarea",
      placeholder: "Выводы, что сработало, что улучшить...",
    });
    analysisArea.value = this.data.analysis;
    analysisArea.rows = 2;
    analysisArea.oninput = () => (this.data.analysis = analysisArea.value);

    const footer = contentEl.createDiv({ cls: "agt-modal-footer" });

    if (this.isEdit && this.onDelete) {
      const deleteBtn = footer.createEl("button", {
        text: "Удалить",
        cls: "agt-btn-danger",
      });
      deleteBtn.onclick = () => {
        this.onDelete();
        this.close();
      };
    }

    const rightGroup = footer.createDiv({ cls: "agt-modal-footer-right" });
    const cancelBtn = rightGroup.createEl("button", {
      text: "Отмена",
      cls: "agt-btn-secondary",
    });
    cancelBtn.onclick = () => this.close();

    const saveBtn = rightGroup.createEl("button", {
      text: this.isEdit ? "Сохранить" : "Создать",
      cls: "agt-btn-primary",
    });
    saveBtn.onclick = () => {
      if (!this.data.title.trim()) {
        new Notice("Введите название цели");
        return;
      }
      this.onSave(this.data);
      this.close();
    };
  }

  onClose() {
    this.contentEl.empty();
  }
}

class DirectionModal extends Modal {
  constructor(app, currentDirection, onSave) {
    super(app);
    this.direction = currentDirection || "";
    this.onSave = onSave;
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    contentEl.empty();
    modalEl.addClass("agt-modal-window");
    contentEl.addClass("agt-modal-content");

    contentEl.createEl("h2", {
      cls: "agt-modal-heading",
      text: "Направление года",
    });

    const group = contentEl.createDiv({ cls: "agt-form-group" });
    group.createEl("label", {
      cls: "agt-form-label",
      text: "Главный фокус и вектор развития",
    });

    const area = group.createEl("textarea", {
      cls: "agt-form-textarea",
      placeholder: "Опишите главный фокус и вектор развития на этот год...",
    });
    area.value = this.direction;
    area.rows = 4;
    area.oninput = () => {
      this.direction = area.value;
    };

    const footer = contentEl.createDiv({ cls: "agt-modal-footer" });
    const rightGroup = footer.createDiv({ cls: "agt-modal-footer-right" });

    const cancelBtn = rightGroup.createEl("button", {
      text: "Отмена",
      cls: "agt-btn-secondary",
    });
    cancelBtn.onclick = () => this.close();

    const saveBtn = rightGroup.createEl("button", {
      text: "Сохранить",
      cls: "agt-btn-primary",
    });
    saveBtn.onclick = () => {
      this.onSave(this.direction.trim());
      this.close();
    };
  }

  onClose() {
    this.contentEl.empty();
  }
}

module.exports = class GoalTrackerPlugin extends Plugin {
  async onload() {
    this.expandedGoals = new Set();
    this.statusFilter = "все";
    this.sortOrder = "default";
    this.showMonthlySummary = false;

    this.refreshQueued = false;
    this.refreshSequence = 0;

    console.log("[Goals Tracker] Plugin loaded");

    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => {
        this.scheduleRefresh();
      }),
    );

    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        this.scheduleRefresh();
      }),
    );

    this.registerEvent(
      this.app.workspace.on("file-open", () => {
        this.scheduleRefresh();
      }),
    );

    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (file.path === this.app.workspace.getActiveFile()?.path) {
          this.scheduleRefresh();
        }
      }),
    );

    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file.path === this.app.workspace.getActiveFile()?.path) {
          this.scheduleRefresh();
        }
      }),
    );

    this.app.workspace.onLayoutReady(() => {
      this.scheduleRefresh();
    });
  }

  scheduleRefresh() {
    if (this.refreshQueued) return;

    this.refreshQueued = true;

    requestAnimationFrame(() => {
      this.refreshQueued = false;
      this.refreshActiveView();
    });
  }

  async refreshActiveView() {
    const sequence = ++this.refreshSequence;

    try {
      const view = this.app.workspace.getActiveViewOfType(MarkdownView);

      if (!view || !view.file) return;

      // Поддержка разных структур Preview
      const readingView = view.contentEl.querySelector(
        ".markdown-reading-view",
      );

      const previewView = view.contentEl.querySelector(
        ".markdown-preview-view",
      );

      const previewContainer = readingView || previewView;

      if (!previewContainer) {
        console.log(
          "[Goals Tracker] Preview container not found",
          view.contentEl,
        );
        return;
      }

      // Проверяем режим просмотра
      if (view.getMode() !== "preview") {
        previewContainer.querySelector(".agt-root")?.remove();

        previewContainer
          .querySelector(".markdown-preview-section")
          ?.classList.remove("agt-hidden-preview");

        return;
      }

      // Читаем содержимое заметки
      const content = await this.app.vault.read(view.file);

      // Защита от переключения заметок во время чтения
      if (
        sequence !== this.refreshSequence ||
        this.app.workspace.getActiveFile()?.path !== view.file.path
      ) {
        return;
      }

      const parsed = this.parseGoals(content);

      const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);

      const isTrackerNote = Boolean(
        fmMatch &&
        /^goals-tracker:\s*(?:true|"true"|'true')\s*$/im.test(fmMatch[1]),
      );

      if (!isTrackerNote) {
        previewContainer.querySelector(".agt-root")?.remove();

        previewContainer
          .querySelector(".markdown-preview-section")
          ?.classList.remove("agt-hidden-preview");

        return;
      }

      // Находим область обычного Markdown
      const previewSection = previewContainer.querySelector(
        ".markdown-preview-section",
      );

      // Создаём контейнер интерфейса
      let root = previewContainer.querySelector(".agt-root");

      if (!root) {
        root = document.createElement("div");
        root.className = "agt-root";

        previewContainer.appendChild(root);
      }

      // Скрываем обычное содержимое заметки
      if (previewSection) {
        previewSection.classList.add("agt-hidden-preview");
      }

      // Рисуем трекер
      this.renderCards(
        root,
        parsed.goals,
        view.file,
        parsed.direction,
        parsed.frontmatterRaw,
      );

      console.log("[Goals Tracker] Dashboard rendered");
    } catch (error) {
      console.error("[Goals Tracker] Rendering error:", error);
    }
  }

  onunload() {
    document.querySelectorAll(".agt-root").forEach((el) => el.remove());
    document.querySelectorAll(".agt-hidden-preview").forEach((el) => {
      el.classList.remove("agt-hidden-preview");
    });
  }

  getCurrentYearMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }

  async refreshActiveView() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view || !view.file) return;

    const previewContainer = view.contentEl.querySelector(
      ".markdown-preview-view",
    );
    if (!previewContainer) return;

    const previewSection = previewContainer.querySelector(
      ".markdown-preview-section",
    );
    const cache = this.app.metadataCache.getFileCache(view.file);
    const isTrackerNote = cache?.frontmatter?.["goals-tracker"] === true;

    if (!isTrackerNote || view.getMode() !== "preview") {
      const existing = previewContainer.querySelector(".agt-root");
      if (existing) existing.remove();
      if (previewSection) previewSection.classList.remove("agt-hidden-preview");
      return;
    }

    if (previewSection) {
      previewSection.classList.add("agt-hidden-preview");
    }

    let root = previewContainer.querySelector(".agt-root");
    if (!root) {
      root = document.createElement("div");
      root.className = "agt-root";
      root.addEventListener("dblclick", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      previewContainer.appendChild(root);
    }

    const content = await this.app.vault.read(view.file);
    const { frontmatterRaw, direction, goals } = this.parseGoals(content);
    this.renderCards(root, goals, view.file, direction, frontmatterRaw);
  }

  parseGoals(content) {
    const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    const frontmatterRaw = fmMatch
      ? fmMatch[0].trim()
      : "---\ngoals-tracker: true\n---";
    const body = fmMatch ? content.slice(fmMatch[0].length) : content;

    const parts = body.split(/^## /m);
    const introBlock = parts[0] || "";
    const sections = parts.slice(1);

    let direction = "";
    const dirMatch = introBlock.match(/^-\s*direction:\s*(.*)$/m);
    if (dirMatch) {
      direction = dirMatch[1].trim();
    }

    const parsedGoals = sections.map((section) => {
      const lines = section.split(/\r?\n/);
      const title = lines[0].trim();

      let period = "";
      let criteria = "";
      let type = "ведущая";
      let status = "активная";
      let equity = 100;
      let doneSummary = "";
      let analysis = "";
      const tasks = [];

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();

        if (line.startsWith("- period:")) {
          period = line.replace("- period:", "").trim();
        } else if (line.startsWith("- criteria:")) {
          criteria = line.replace("- criteria:", "").trim();
        } else if (line.startsWith("- type:")) {
          type = line.replace("- type:", "").trim().toLowerCase();
        } else if (line.startsWith("- status:")) {
          status = line.replace("- status:", "").trim().toLowerCase();
        } else if (line.startsWith("- equity:")) {
          const val = parseInt(line.replace("- equity:", "").trim(), 10);
          equity = isNaN(val) ? 100 : val;
        } else if (line.startsWith("- done:")) {
          doneSummary = line.replace("- done:", "").trim();
        } else if (line.startsWith("- analysis:")) {
          analysis = line.replace("- analysis:", "").trim();
        } else {
          const taskMatch = line.match(/^-\s*\[([ xX])\]\s*(.*)$/);
          if (taskMatch) {
            const done = taskMatch[1].toLowerCase() === "x";
            let rawText = taskMatch[2].trim();
            let doneDate = "";
            const dateMatch = rawText.match(/\(done:\s*(\d{4}-\d{2})\)$/);
            if (dateMatch) {
              doneDate = dateMatch[1];
              rawText = rawText
                .replace(/\s*\(done:\s*\d{4}-\d{2}\)$/, "")
                .trim();
            }
            tasks.push({
              done,
              text: rawText,
              doneDate,
            });
          }
        }
      }

      const completedCount = tasks.filter((t) => t.done).length;
      const progress =
        tasks.length > 0
          ? Math.round((completedCount / tasks.length) * 100)
          : status === "выполнена"
            ? 100
            : 0;

      return {
        title,
        period,
        type,
        status,
        equity,
        criteria,
        tasks,
        completedCount,
        progress,
        doneSummary,
        analysis,
      };
    });

    return { frontmatterRaw, direction, goals: parsedGoals };
  }

  serializeGoalBlock(g) {
    const validTasks = (g.subtasks || g.tasks || [])
      .filter((t) => t.text.trim().length > 0)
      .map((t) => {
        const suffix = t.done && t.doneDate ? ` (done: ${t.doneDate})` : "";
        return `- [${t.done ? "x" : " "}] ${t.text.trim()}${suffix}`;
      })
      .join("\n");

    return [
      `## ${g.title.trim()}`,
      `- period: ${(g.period || "Весь год").trim()}`,
      `- type: ${g.type || "ведущая"}`,
      `- status: ${g.status || "активная"}`,
      `- equity: ${g.equity !== undefined ? g.equity : 100}`,
      `- criteria: ${(g.criteria || "").trim()}`,
      ``,
      `### Подзадачи`,
      validTasks,
      ``,
      `### Итоги и анализ`,
      `- done: ${(g.doneSummary || "").trim()}`,
      `- analysis: ${(g.analysis || "").trim()}`,
    ].join("\n");
  }

  async saveAllGoalsToFile(file, frontmatterRaw, direction, goals) {
    const dirClean = (direction || "").replace(/\r?\n/g, " ").trim();
    const dirBlock = dirClean ? `\n- direction: ${dirClean}\n` : "\n";
    const goalsText = goals.map((g) => this.serializeGoalBlock(g)).join("\n\n");
    const updated = `${frontmatterRaw}${dirBlock}\n${goalsText}\n`;
    await this.app.vault.modify(file, updated);
  }

  buildMonthlyStats(goals, yearNum) {
    const months = Array.from({ length: 12 }, (_, idx) => {
      const mNum = String(idx + 1).padStart(2, "0");
      return {
        index: idx,
        key: `${yearNum}-${mNum}`,
        name: MONTH_NAMES[idx],
        quarter: Math.floor(idx / 3) + 1,
        completedTasks: [],
        completedGoals: [],
      };
    });

    const undatedTasks = [];

    goals.forEach((g) => {
      if (g.status === "в архиве") return;

      g.tasks.forEach((t) => {
        if (!t.done) return;
        if (t.doneDate) {
          const mMatch = t.doneDate.match(/^(\d{4})-(\d{2})$/);
          if (mMatch && mMatch[1] === String(yearNum)) {
            const mIdx = parseInt(mMatch[2], 10) - 1;
            if (mIdx >= 0 && mIdx < 12) {
              months[mIdx].completedTasks.push({
                text: t.text,
                goalTitle: g.title,
                goalType: g.type,
              });
              return;
            }
          }
        }
        undatedTasks.push({
          text: t.text,
          goalTitle: g.title,
          goalType: g.type,
        });
      });

      if (g.status === "выполнена") {
        const datedSubtasks = g.tasks
          .map((t) => t.doneDate)
          .filter((d) => d && d.startsWith(`${yearNum}-`))
          .sort();
        if (datedSubtasks.length > 0) {
          const lastDate = datedSubtasks[datedSubtasks.length - 1];
          const mIdx = parseInt(lastDate.split("-")[1], 10) - 1;
          if (mIdx >= 0 && mIdx < 12) {
            months[mIdx].completedGoals.push(g);
          }
        }
      }
    });

    const quarters = [1, 2, 3, 4].map((q) => {
      const qMonths = months.filter((m) => m.quarter === q);
      const tasksCount = qMonths.reduce(
        (s, m) => s + m.completedTasks.length,
        0,
      );
      const goalsCount = qMonths.reduce(
        (s, m) => s + m.completedGoals.length,
        0,
      );
      return { quarter: q, tasksCount, goalsCount, months: qMonths };
    });

    return { months, quarters, undatedTasks };
  }

  renderCards(root, goals, file, direction = "", frontmatterRaw = "") {
    root.innerHTML = "";

    const fileName = file.basename;
    const yearMatch = fileName.match(/\b(20\d{2})\b/);
    const yearNum = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
    const yearStr = yearMatch ? ` ${yearMatch[1]}` : "";

    // Шапка страницы
    const headerRow = document.createElement("div");
    headerRow.className = "agt-header-row";

    const headerSpacer = document.createElement("div");
    headerSpacer.className = "agt-header-side";

    const pageTitle = document.createElement("h1");
    pageTitle.className = "agt-page-title";
    pageTitle.textContent = `Годовые цели${yearStr}`;

    const headerRight = document.createElement("div");
    headerRight.className = "agt-header-side agt-header-right";

    const addBtn = document.createElement("button");
    addBtn.className = "agt-add-goal-btn";
    addBtn.textContent = "+ Новая цель";
    addBtn.onclick = () => {
      new GoalModal(this.app, null, async (newGoalData) => {
        const updatedGoals = [
          ...goals,
          {
            title: newGoalData.title,
            period: newGoalData.period,
            type: newGoalData.type,
            status: newGoalData.status,
            equity: newGoalData.equity,
            criteria: newGoalData.criteria,
            tasks: newGoalData.subtasks,
            doneSummary: newGoalData.doneSummary,
            analysis: newGoalData.analysis,
          },
        ];
        await this.saveAllGoalsToFile(
          file,
          frontmatterRaw,
          direction,
          updatedGoals,
        );
      }).open();
    };
    headerRight.appendChild(addBtn);

    headerRow.appendChild(headerSpacer);
    headerRow.appendChild(pageTitle);
    headerRow.appendChild(headerRight);
    root.appendChild(headerRow);

    // Секция общей сводки года
    const activeAndDone = goals.filter((g) => g.status !== "в архиве");
    const totalProgress =
      activeAndDone.length > 0
        ? Math.round(
            activeAndDone.reduce((sum, g) => sum + g.progress, 0) /
              activeAndDone.length,
          )
        : 0;

    const leadGoalsCount = activeAndDone.filter(
      (g) => g.type === "ведущая",
    ).length;
    const suppGoalsCount = activeAndDone.filter(
      (g) => g.type === "поддерживающая",
    ).length;

    const summaryCard = document.createElement("div");
    summaryCard.className = "agt-summary-card";
    summaryCard.innerHTML = `
			<div class="agt-summary-direction">
				<div class="agt-summary-dir-top">
					<span class="agt-summary-label">Направление года</span>
					<button class="agt-edit-dir-btn" aria-label="Изменить направление года" title="Изменить направление года">✎</button>
				</div>
				<div class="agt-summary-text">${direction ? this.escapeHtml(direction) : "Нажмите, чтобы задать направление года..."}</div>
			</div>
			<div class="agt-summary-metrics">
				<div class="agt-metric-box">
					<span class="agt-summary-label">Цели по типам</span>
					<div class="agt-metric-types">
						<span class="agt-tag-lead">Ведущие: <strong>${leadGoalsCount}</strong></span>
						<span class="agt-tag-supp">Поддерживающие: <strong>${suppGoalsCount}</strong></span>
					</div>
				</div>
				<div class="agt-metric-box agt-metric-progress">
					<div class="agt-progress-info">
						<span>Общий прогресс года</span>
						<strong>${totalProgress}%</strong>
					</div>
					<div class="agt-progress-bar agt-progress-bar-wide">
						<div class="agt-progress-fill" style="width: ${totalProgress}%"></div>
						<div class="agt-progress-min-marker" title="Минимум выполнения: 80%"></div>
					</div>
				</div>
			</div>
		`;

    const openDirectionEditor = () => {
      new DirectionModal(this.app, direction, async (newDir) => {
        await this.saveAllGoalsToFile(file, frontmatterRaw, newDir, goals);
      }).open();
    };

    const editDirBtn = summaryCard.querySelector(".agt-edit-dir-btn");
    if (editDirBtn) editDirBtn.onclick = openDirectionEditor;

    const dirTextEl = summaryCard.querySelector(".agt-summary-text");
    if (dirTextEl) dirTextEl.onclick = openDirectionEditor;

    root.appendChild(summaryCard);

    if (goals.length === 0) {
      const empty = document.createElement("div");
      empty.className = "agt-empty";
      empty.textContent =
        "Цели не найдены. Нажмите «+ Новая цель» или добавьте ## Название цели в заметку.";
      root.appendChild(empty);
      return;
    }

    // Панель управления
    const controlsBar = document.createElement("div");
    controlsBar.className = "agt-controls-bar";

    const segmentedFilter = document.createElement("div");
    segmentedFilter.className = "agt-segmented-filter";

    const filterTabs = [
      { id: "все", label: "Все" },
      { id: "активная", label: "Активные" },
      { id: "выполнена", label: "Выполненные" },
      { id: "в архиве", label: "В архиве" },
    ];

    filterTabs.forEach((tab) => {
      const btn = document.createElement("button");
      btn.className = `agt-seg-btn ${this.statusFilter === tab.id ? "is-active" : ""}`;
      btn.textContent = tab.label;
      btn.onclick = () => {
        this.statusFilter = tab.id;
        this.renderCards(root, goals, file, direction, frontmatterRaw);
      };
      segmentedFilter.appendChild(btn);
    });

    controlsBar.appendChild(segmentedFilter);

    const sortGroup = document.createElement("div");
    sortGroup.className = "agt-sort-group";

    const sortLabel = document.createElement("span");
    sortLabel.className = "agt-sort-label";
    sortLabel.textContent = "Прогресс:";
    sortGroup.appendChild(sortLabel);

    const sortOptions = [
      { id: "desc", label: "↓", title: "По убыванию прогресса" },
      { id: "asc", label: "↑", title: "По возрастанию прогресса" },
    ];

    sortOptions.forEach((opt) => {
      const pill = document.createElement("button");
      pill.className = `agt-sort-pill ${this.sortOrder === opt.id ? "is-active" : ""}`;
      pill.textContent = opt.label;
      pill.title = opt.title;
      pill.onclick = () => {
        this.sortOrder = this.sortOrder === opt.id ? "default" : opt.id;
        this.renderCards(root, goals, file, direction, frontmatterRaw);
      };
      sortGroup.appendChild(pill);
    });

    controlsBar.appendChild(sortGroup);
    root.appendChild(controlsBar);

    let indexedGoals = goals
      .map((goal, originalIdx) => ({ goal, originalIdx }))
      .filter(({ goal }) => {
        if (this.statusFilter === "все") return true;
        return goal.status === this.statusFilter;
      });

    if (this.sortOrder === "asc") {
      indexedGoals.sort((a, b) => a.goal.progress - b.goal.progress);
    } else if (this.sortOrder === "desc") {
      indexedGoals.sort((a, b) => b.goal.progress - a.goal.progress);
    }

    if (indexedGoals.length === 0) {
      const emptyFilter = document.createElement("div");
      emptyFilter.className = "agt-empty";
      emptyFilter.textContent = "В этой категории пока нет целей.";
      root.appendChild(emptyFilter);
    } else {
      const grid = document.createElement("div");
      grid.className = "agt-grid";

      indexedGoals.forEach(({ goal, originalIdx }) => {
        const card = document.createElement("div");
        card.className = `agt-card agt-card-type-${goal.type === "ведущая" ? "lead" : "supp"} ${
          goal.status === "в архиве" ? "is-archived" : ""
        }`;

        // Уровень 1: Заголовок цели
        const titleEl = document.createElement("h3");
        titleEl.className = "agt-card-title";
        titleEl.textContent = goal.title;
        titleEl.title = "Нажмите, чтобы редактировать или удалить цель";
        titleEl.onclick = () => {
          new GoalModal(
            this.app,
            goal,
            async (editedData) => {
              const updatedGoals = [...goals];
              updatedGoals[originalIdx] = {
                title: editedData.title,
                period: editedData.period,
                type: editedData.type,
                status: editedData.status,
                equity: editedData.equity,
                criteria: editedData.criteria,
                tasks: editedData.subtasks,
                doneSummary: editedData.doneSummary,
                analysis: editedData.analysis,
              };
              await this.saveAllGoalsToFile(
                file,
                frontmatterRaw,
                direction,
                updatedGoals,
              );
            },
            async () => {
              const updatedGoals = goals.filter((_, i) => i !== originalIdx);
              this.expandedGoals.delete(goal.title);
              await this.saveAllGoalsToFile(
                file,
                frontmatterRaw,
                direction,
                updatedGoals,
              );
            },
          ).open();
        };
        card.appendChild(titleEl);

        // Уровень 2: Период отдельной строкой
        if (goal.period) {
          const periodRow = document.createElement("div");
          periodRow.className = "agt-card-period-row";
          periodRow.textContent = `📅 ${goal.period}`;
          card.appendChild(periodRow);
        }

        // Уровень 3: Все теги в отдельной строке (тип, статус, пакет акций)
        const tagsRow = document.createElement("div");
        tagsRow.className = "agt-card-tags-row";

        const typeEl = document.createElement("span");
        typeEl.className =
          goal.type === "ведущая" ? "agt-tag-lead" : "agt-tag-supp";
        typeEl.textContent = goal.type;
        tagsRow.appendChild(typeEl);

        const statusEl = document.createElement("span");
        statusEl.className = `agt-status-pill agt-status-${goal.status.replace(/\s+/g, "-")}`;
        statusEl.textContent = goal.status;
        tagsRow.appendChild(statusEl);

        const equityEl = document.createElement("span");
        equityEl.className = "agt-equity-pill";
        equityEl.title = "Пакет акций: насколько достижение зависит от вас";
        equityEl.textContent = `Акции: ${goal.equity}%`;
        tagsRow.appendChild(equityEl);

        card.appendChild(tagsRow);

        if (goal.criteria) {
          const criteriaEl = document.createElement("div");
          criteriaEl.className = "agt-criteria";
          criteriaEl.innerHTML = `<span class="agt-label">Критерии достижения:</span> ${this.escapeHtml(goal.criteria)}`;
          card.appendChild(criteriaEl);
        }

        const progWrap = document.createElement("div");
        progWrap.className = "agt-progress-wrap";

        const progInfo = document.createElement("div");
        progInfo.className = "agt-progress-info";
        progInfo.innerHTML = `<span>Прогресс (${goal.completedCount} из ${goal.tasks.length})</span><strong>${goal.progress}%</strong>`;

        const progBar = document.createElement("div");
        progBar.className = "agt-progress-bar";

        const progFill = document.createElement("div");
        progFill.className = "agt-progress-fill";
        progFill.style.width = `${goal.progress}%`;

        const minMarker = document.createElement("div");
        minMarker.className = "agt-progress-min-marker";
        minMarker.title = "Минимум выполнения: 80%";

        progBar.appendChild(progFill);
        progBar.appendChild(minMarker);
        progWrap.appendChild(progInfo);
        progWrap.appendChild(progBar);
        card.appendChild(progWrap);

        const isExpanded = this.expandedGoals.has(goal.title);
        const toggleBtn = document.createElement("button");
        toggleBtn.className = `agt-details-toggle-btn ${isExpanded ? "is-open" : ""}`;
        toggleBtn.innerHTML = isExpanded
          ? `<span>Скрыть задачи и итоги</span><span class="agt-toggle-arrow">▴</span>`
          : `<span>Задачи и итоги (${goal.tasks.length})</span><span class="agt-toggle-arrow">▾</span>`;

        const tasksDrawer = document.createElement("div");
        tasksDrawer.className = `agt-tasks-drawer ${isExpanded ? "is-open" : ""}`;

        if (goal.tasks.length === 0) {
          const noTasks = document.createElement("div");
          noTasks.className = "agt-no-tasks";
          noTasks.textContent = "Подзадачи не добавлены";
          tasksDrawer.appendChild(noTasks);
        } else {
          goal.tasks.forEach((task, taskIdx) => {
            const taskRow = document.createElement("div");
            taskRow.className = `agt-task-row ${task.done ? "is-done" : ""}`;
            const dateBadge =
              task.done && task.doneDate
                ? `<span class="agt-task-date-badge">${this.escapeHtml(task.doneDate)}</span>`
                : "";
            taskRow.innerHTML = `
							<span class="agt-task-check">${task.done ? "✓" : ""}</span>
							<span class="agt-task-text">${this.escapeHtml(task.text)}</span>
							${dateBadge}
						`;
            taskRow.onclick = async () => {
              const currentYM = this.getCurrentYearMonth();
              const updatedGoals = goals.map((g, gi) => {
                if (gi !== originalIdx) return g;
                const updatedTasks = g.tasks.map((t, ti) => {
                  if (ti !== taskIdx) return t;
                  const nextDone = !t.done;
                  return {
                    ...t,
                    done: nextDone,
                    doneDate: nextDone ? t.doneDate || currentYM : "",
                  };
                });
                const newDoneCount = updatedTasks.filter((t) => t.done).length;
                let updatedStatus = g.status;
                if (updatedTasks.length > 0) {
                  if (newDoneCount === updatedTasks.length) {
                    updatedStatus = "выполнена";
                  } else if (g.status === "выполнена") {
                    updatedStatus = "активная";
                  }
                }
                return { ...g, status: updatedStatus, tasks: updatedTasks };
              });
              await this.saveAllGoalsToFile(
                file,
                frontmatterRaw,
                direction,
                updatedGoals,
              );
            };
            tasksDrawer.appendChild(taskRow);
          });
        }

        const reflectionBox = document.createElement("div");
        reflectionBox.className = "agt-reflection-box";

        const doneLine = document.createElement("div");
        doneLine.className = "agt-reflection-line";
        doneLine.innerHTML = `<span class="agt-label">Что сделано за год:</span> ${
          goal.doneSummary
            ? this.escapeHtml(goal.doneSummary)
            : '<span class="agt-placeholder-muted">Не заполнено (нажмите на заголовок цели)</span>'
        }`;
        reflectionBox.appendChild(doneLine);

        const analysisLine = document.createElement("div");
        analysisLine.className = "agt-reflection-line";
        analysisLine.innerHTML = `<span class="agt-label">Анализ:</span> ${
          goal.analysis
            ? this.escapeHtml(goal.analysis)
            : '<span class="agt-placeholder-muted">Не заполнено</span>'
        }`;
        reflectionBox.appendChild(analysisLine);

        tasksDrawer.appendChild(reflectionBox);

        toggleBtn.onclick = () => {
          if (this.expandedGoals.has(goal.title)) {
            this.expandedGoals.delete(goal.title);
            tasksDrawer.classList.remove("is-open");
            toggleBtn.classList.remove("is-open");
            toggleBtn.innerHTML = `<span>Задачи и итоги (${goal.tasks.length})</span><span class="agt-toggle-arrow">▾</span>`;
          } else {
            this.expandedGoals.add(goal.title);
            tasksDrawer.classList.add("is-open");
            toggleBtn.classList.add("is-open");
            toggleBtn.innerHTML = `<span>Скрыть задачи и итоги</span><span class="agt-toggle-arrow">▴</span>`;
          }
        };

        card.appendChild(toggleBtn);
        card.appendChild(tasksDrawer);
        grid.appendChild(card);
      });

      root.appendChild(grid);
    }

    // Разделитель и кнопка сводки по месяцам и кварталам
    const divider = document.createElement("hr");
    divider.className = "agt-section-divider";
    root.appendChild(divider);

    const summaryToggleWrap = document.createElement("div");
    summaryToggleWrap.className = "agt-monthly-toggle-wrap";

    const monthlyBtn = document.createElement("button");
    monthlyBtn.className = `agt-monthly-toggle-btn ${this.showMonthlySummary ? "is-open" : ""}`;
    monthlyBtn.innerHTML = this.showMonthlySummary
      ? `<span>Скрыть сводку по месяцам и кварталам</span><span class="agt-toggle-arrow">▴</span>`
      : `<span>Сводка по месяцам и кварталам</span><span class="agt-toggle-arrow">▾</span>`;

    summaryToggleWrap.appendChild(monthlyBtn);
    root.appendChild(summaryToggleWrap);

    const monthlyDrawer = document.createElement("div");
    monthlyDrawer.className = `agt-monthly-drawer ${this.showMonthlySummary ? "is-open" : ""}`;

    const { months, quarters, undatedTasks } = this.buildMonthlyStats(
      goals,
      yearNum,
    );

    // Блок кварталов (Q1–Q4)
    const quartersGrid = document.createElement("div");
    quartersGrid.className = "agt-quarters-grid";

    quarters.forEach((q) => {
      const qCard = document.createElement("div");
      qCard.className = `agt-quarter-card ${q.tasksCount > 0 || q.goalsCount > 0 ? "has-activity" : ""}`;
      qCard.innerHTML = `
				<div class="agt-quarter-title">Q${q.quarter}</div>
				<div class="agt-quarter-stats">
					<span>Завершено задач: <strong>${q.tasksCount}</strong></span>
					<span>Завершено целей: <strong>${q.goalsCount}</strong></span>
				</div>
			`;
      quartersGrid.appendChild(qCard);
    });
    monthlyDrawer.appendChild(quartersGrid);

    // Сетка 12 месяцев
    const monthsGrid = document.createElement("div");
    monthsGrid.className = "agt-months-grid";

    months.forEach((m) => {
      const hasItems =
        m.completedTasks.length > 0 || m.completedGoals.length > 0;
      const mCard = document.createElement("div");
      mCard.className = `agt-month-card ${hasItems ? "has-items" : "is-empty"}`;

      const mHeader = document.createElement("div");
      mHeader.className = "agt-month-header";
      mHeader.innerHTML = `
				<span class="agt-month-name">${m.name}</span>
				<span class="agt-month-count">${m.completedTasks.length}</span>
			`;
      mCard.appendChild(mHeader);

      if (!hasItems) {
        const emptyM = document.createElement("div");
        emptyM.className = "agt-month-empty";
        emptyM.textContent = "Нет закрытых задач";
        mCard.appendChild(emptyM);
      } else {
        const list = document.createElement("div");
        list.className = "agt-month-items";

        m.completedGoals.forEach((cg) => {
          const gItem = document.createElement("div");
          gItem.className = "agt-month-goal-badge";
          gItem.textContent = `🏆 Цель: ${cg.title}`;
          list.appendChild(gItem);
        });

        m.completedTasks.forEach((ct) => {
          const tItem = document.createElement("div");
          tItem.className = "agt-month-task-item";
          tItem.innerHTML = `
						<span class="agt-month-task-dot ${ct.goalType === "ведущая" ? "is-lead" : "is-supp"}"></span>
						<span class="agt-month-task-body">
							<span class="agt-month-task-text">${this.escapeHtml(ct.text)}</span>
							<span class="agt-month-task-goal">${this.escapeHtml(ct.goalTitle)}</span>
						</span>
					`;
          list.appendChild(tItem);
        });

        mCard.appendChild(list);
      }

      monthsGrid.appendChild(mCard);
    });

    monthlyDrawer.appendChild(monthsGrid);

    if (undatedTasks.length > 0) {
      const undatedBox = document.createElement("div");
      undatedBox.className = "agt-undated-note";
      undatedBox.textContent = `Задач без отметки месяца (отмечены ранее): ${undatedTasks.length} — снимите и поставьте галочку заново, чтобы привязать к текущему месяцу.`;
      monthlyDrawer.appendChild(undatedBox);
    }

    monthlyBtn.onclick = () => {
      this.showMonthlySummary = !this.showMonthlySummary;
      monthlyDrawer.classList.toggle("is-open", this.showMonthlySummary);
      monthlyBtn.classList.toggle("is-open", this.showMonthlySummary);
      monthlyBtn.innerHTML = this.showMonthlySummary
        ? `<span>Скрыть сводку по месяцам и кварталам</span><span class="agt-toggle-arrow">▴</span>`
        : `<span>Сводка по месяцам и кварталам</span><span class="agt-toggle-arrow">▾</span>`;
    };

    root.appendChild(monthlyDrawer);
  }

  escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
};
