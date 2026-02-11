document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const errorBox = document.getElementById("errorBox");

  function showError(msg) {
    if (errorBox) errorBox.innerText = msg;
    else alert(msg);
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      showError("");

      const username = document.getElementById("username").value.trim();
      const password = document.getElementById("password").value;

      try {
        const res = await fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password })
        });

        const data = await res.json();

        if (res.ok) {
          localStorage.setItem("user", JSON.stringify(data.user));
          window.location.href = "/chat.html";
        } else {
          showError(data.message || "Login failed");
        }
      } catch (err) {
        showError("Server error. Please try again.");
      }
    });
  }
});