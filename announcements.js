// ANNOUNCEMENTS: shows the latest admin announcements at the top of the
// dashboard. The section stays hidden when there aren't any.

(function () {
  const section = document.getElementById("dashboard-announcements");
  const feed = document.getElementById("announcements-feed");

  if (!section || !feed) {
    return;
  }

  (async function () {
    const user = await getCurrentUser();

    if (!user) {
      return;
    }

    const { data, error } = await _supabase
      .from("ceoxb_announcements")
      .select("id, title, body, created_at")
      .order("created_at", { ascending: false })
      .limit(3);

    if (error || !data || data.length === 0) {
      return;
    }

    data.forEach(function (item) {
      const article = document.createElement("article");
      article.className = "announcement-item";

      const title = document.createElement("h3");
      title.textContent = item.title;

      const date = document.createElement("span");
      date.className = "announcement-date";
      date.textContent = new Date(item.created_at).toLocaleDateString(undefined, {
        month: "short", day: "numeric", year: "numeric"
      });

      const body = document.createElement("p");
      body.textContent = item.body;

      article.append(title, date, body);
      feed.appendChild(article);
    });

    section.hidden = false;
  })();
})();
