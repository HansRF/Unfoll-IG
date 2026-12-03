function normalizeUsername(value) {
  if (typeof value !== "string" || !value.trim()) return null;

  const candidate = value.trim();
  let username = candidate;

  if (/^https?:\/\//i.test(candidate)) {
    try {
      const segments = new URL(candidate).pathname.split("/").filter(Boolean);
      username = segments[0] === "_u" ? segments[1] : segments[0];
    } catch {
      return null;
    }
  }

  if (!username) return null;
  return username.replace(/^@/, "").toLowerCase();
}

function extractUsernames(json, type) {
  const relationshipKey = type === "followers"
    ? "relationships_followers"
    : "relationships_following";
  const entries = Array.isArray(json) ? json : json?.[relationshipKey];

  if (!Array.isArray(entries)) {
    throw new Error(`Format file ${type} tidak dikenali.`);
  }

  return entries
    .map(item => {
      const data = item?.string_list_data?.[0];
      return normalizeUsername(data?.value || data?.href || item?.title);
    })
    .filter(Boolean);
}

function readInstagramFiles(files, type) {
  return Promise.all(Array.from(files, file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(extractUsernames(JSON.parse(reader.result), type));
      } catch (error) {
        reject(new Error(`${file.name}: ${error.message}`));
      }
    };
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}.`));
    reader.readAsText(file);
  }))).then(lists => [...new Set(lists.flat())]);
}

function appendAccountList(container, title, usernames) {
  const section = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = `${title} (${usernames.length})`;
  section.appendChild(heading);

  if (usernames.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "Tidak ada akun dalam kategori ini.";
    section.appendChild(empty);
  } else {
    const list = document.createElement("ul");
    usernames.forEach(username => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = `https://www.instagram.com/${encodeURIComponent(username)}/`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `@${username}`;
      item.appendChild(link);
      list.appendChild(item);
    });
    section.appendChild(list);
  }

  container.appendChild(section);
}

document.querySelectorAll('.file-field input[type="file"]').forEach(input => {
  input.addEventListener("change", () => {
    const field = input.closest(".file-field");
    const status = document.querySelector(`[data-status-for="${input.id}"]`);
    const fileCount = input.files.length;

    field.classList.toggle("has-files", fileCount > 0);
    status.textContent = fileCount === 0
      ? "Belum dipilih"
      : `${fileCount} file dipilih`;
  });
});

async function cekNonFollback() {
  const followersInput = document.getElementById("followersFile");
  const followingInput = document.getElementById("followingFile");
  const previousFollowersInput = document.getElementById("previousFollowersFile");
  const hasil = document.getElementById("hasil");
  const button = document.getElementById("checkButton");
  hasil.replaceChildren();
  button.disabled = true;
  button.querySelector("span").textContent = "Memproses...";

  try {
    if (followersInput.files.length === 0 || followingInput.files.length === 0) {
      throw new Error("Pilih file followers dan following terlebih dahulu.");
    }

    const [followers, following] = await Promise.all([
      readInstagramFiles(followersInput.files, "followers"),
      readInstagramFiles(followingInput.files, "following")
    ]);
    const followersSet = new Set(followers);
    const notFollowingBack = following.filter(username => !followersSet.has(username));

    appendAccountList(hasil, "Tidak follow balik", notFollowingBack);

    if (previousFollowersInput.files.length > 0) {
      const previousFollowers = await readInstagramFiles(
        previousFollowersInput.files,
        "followers"
      );
      const currentFollowersSet = new Set(followers);
      const noLongerFollowing = previousFollowers.filter(
        username => !currentFollowersSet.has(username)
      );
      appendAccountList(hasil, "Unfollow / tidak lagi tercatat dibanding snapshot lama", noLongerFollowing);
      const caveat = document.createElement("p");
      caveat.textContent = "Perubahan ini menunjukkan akun yang hilang dari daftar follower; akun yang dinonaktifkan atau dihapus juga bisa tidak lagi muncul.";
      hasil.appendChild(caveat);
    } else {
      const note = document.createElement("p");
      note.textContent = "Untuk mengetahui siapa yang unfollow kamu, unggah juga file followers dari ekspor lama. Satu ekspor terbaru saja tidak menyimpan riwayat siapa yang dulu follow.";
      hasil.appendChild(note);
    }
  } catch (error) {
    const message = document.createElement("p");
    message.className = "error";
    message.textContent = error.message;
    hasil.appendChild(message);
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "Cek Sekarang";
  }
}
