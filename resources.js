// RESOURCES: learning resources added by admins (learn.html). Uses the
// page's existing search box and category filter.

(function () {
  const grid = document.getElementById("resource-grid");

  if (!grid) {
    return;
  }

  const empty = document.getElementById("resource-empty");
  const count = document.getElementById("resource-count");
  const search = document.getElementById("learn-search");
  const category = document.getElementById("learn-category");
  let cards = [];

  // Only link to secure web addresses
  function safeUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch (error) {
      return "";
    }
  }

  function filterResources() {
    const query = search ? search.value.trim().toLowerCase() : "";
    const chosen = category ? category.value : "all";
    let visible = 0;

    cards.forEach(function (card) {
      const show = card.textContent.toLowerCase().includes(query) &&
        (chosen === "all" || card.dataset.category === chosen);
      card.hidden = !show;
      if (show) visible++;
    });

    count.textContent = cards.length ? visible + " resources" : "";
    empty.hidden = visible !== 0;
    empty.textContent = cards.length
      ? "No resources match your search."
      : "No resources have been added yet.";
  }

  function addCard(item) {
    const href = safeUrl(item.url);

    if (!href) {
      return;
    }

    const card = document.createElement("article");
    card.className = "learn-topic-card resource-card";
    card.dataset.category = item.category;

    const label = document.createElement("span");
    label.className = "learn-category";
    label.textContent = item.category;

    const title = document.createElement("h3");
    title.textContent = item.title;

    const description = document.createElement("p");
    description.textContent = item.description || "";

    const link = document.createElement("a");
    link.className = "resource-link";
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open resource ↗";
    link.setAttribute("aria-label", "Open " + item.title + " (opens in a new tab)");

    card.append(label, title, description, link);
    grid.appendChild(card);
    cards.push(card);
  }

  if (search) search.addEventListener("input", filterResources);
  if (category) category.addEventListener("change", filterResources);

  (async function () {
    const user = await getCurrentUser();

    if (!user) {
      return;
    }

    const { data, error } = await _supabase
      .from("ceoxb_resources")
      .select("id, title, url, category, description")
      .order("created_at", { ascending: false });

    if (error) {
      empty.hidden = false;
      empty.textContent = "Unable to load resources. Please refresh the page.";
      return;
    }

    (data || []).forEach(addCard);
    filterResources();
  })();
})();
