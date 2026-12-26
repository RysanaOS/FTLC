# Publish Raycc on GitHub

The full project includes a static browser playground. GitHub Pages can serve it directly from the root of the repository. Visitors can compile programs without installing Node.js or entering an API key.

## 1. Create a repository

1. Sign in and open [New repository](https://github.com/new).
2. Choose your account and enter `raycc` for the repository name.
3. Choose **Public** if you want to use GitHub Pages on GitHub Free. Your code and the published site will be visible to everyone.
4. Leave the README, .gitignore and license options off. Select **Create repository**.

## 2. Upload the full project

1. On the empty repository page, select **uploading an existing file**. In a repository that already has files, use **Add file → Upload files**.
2. In Windows File Explorer, open the prepared **GitHub** folder. If you downloaded the ZIP, extract it first. You should see `index.html`, `README.md`, `package.json` and the source folders together.
3. Press **Ctrl+A** inside that folder. Drag the selected files and folders into GitHub's upload area. Keep the directory structure intact. Leave the enclosing folder and ZIP on your computer.
4. Check that `index.html` appears at the top level and that the list includes `src/compiler.js`, `playground/worker.js` and `examples/fibonacci.c`. Include `.github/workflows/test.yml` for automated tests.
5. Enter `Initial Raycc release` as the commit message and select **Commit changes**. Use the default branch, usually `main`.

## 3. Publish the interactive site

1. In your repository, select **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose the branch you uploaded to, normally **main**, and the folder **/(root)**. Select **Save**.
4. Allow up to 10 minutes. Return to **Settings → Pages** and select **Visit site**. For a repository called `raycc`, the address is usually `https://YOUR-USERNAME.github.io/raycc/`.
5. Confirm the Fibonacci example returns **144**. Select `gcd.cpp` and check that it returns **42**.

Each later commit to the selected branch updates the site. The repository and the Pages site have separate URLs. Share the Pages URL with people who want to run the playground.

## Troubleshooting

- **404 or a README instead of the playground** — Check that `index.html` is beside `README.md` in the selected branch's root. A nested `GitHub/index.html` puts the site one level too deep.
- **Examples fail to load** — Keep `examples`, `playground` and `src` beside `index.html`. For local testing, run `npm start` from the full project and open [localhost](http://127.0.0.1:4173/). Opening the HTML file directly can block modules and workers.
- **Other static hosts** — The separate **Website** folder contains just the files needed by the browser. To refresh it after editing the source, run `npm run build` in the full project. Publish the contents of `deploy/Website`. No server process is required.

See GitHub's [upload instructions](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository) and [Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
