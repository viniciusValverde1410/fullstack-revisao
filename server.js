import express from "express";
import session from "express-session";
import { Pool } from "pg";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Banco PostgreSQL
const pool = new Pool({
  user: "postgres",
  host: "localhost",
  database: "pizzaria",
  password: "amods",
  port: 7777,
});

// Configurações
app.use(express.urlencoded({ extended: true }));
app.use (session({ secret: "pizzaria2025", resave: false, saveUninitialized: true }));
app.set("View engine" , "ejs");
app.set("views" , path.join(__dirname, "views"));

// Verifica se o usuário está logado e redireciona ele para a página correta
function protect(req, res, next) {
    if (!req.session.usuario) {
    return res.redirect("/");
    }
    next();
}

//Login 
app.get("/", (req, res) => res.render("login", { erro: null }));    

app.post("/login", async (req, res) => {
    const {email, senha} = req.body;
    const result = await pool.query("SELECT * FROM usuarios WHERE email = $1 AND senha = $2", [email, senha]);
    if (result.rows.length > 0) {
        req.session.usuario = result.rows[0];
        res.redirect("/dashboard");
    } else {
        res.render("login", { erro: "Email ou senha incorretos." });
    }
});

// Logout
app.get("/logout", (req, res) => {
    req.session.destroy();
    res.redirect("/");
});

// Dashboard (página protegida)
app.get("/dashboard", protect, async (req, res) => { // protect = está logado?
    const busca  = req.query.busca || "";
    const query = busca ? "SELECT * FROM pizzas WHERE nome ILIKE $1 ORDER BY nome" : "SELECT * FROM pizzas ORDER BY nome";
    const pizzas = await pool.query(query, busca ? [`%${busca}%`] : []);
    const vendas = await pool.query(`
        SELECT v.id u.nome AS usuario, l.nome AS pizza, v.quantidade,
                    TO_CHAR(v.data_venda, 'DD/MMM HH24:MI') AS data
        FROM vendas v
        JOIN usuarios u ON u.id = v.usuario.id
        JOIN pizzas l ON l.id = v.pizza.id
        ORDER BY v.data_venda DESC LIMIT 5
        `);
    res.render("dashboard", { usuario: req.session.usuario, pizzas: pizzas.rows, vendas: vendas.rows, busca });
});

// 🍕 Cadastrar pizza 
app.post("/pizzas", protect, async (req, res) => {
    const { nome, preco, estoque } = req.body;
    if ( !nome || !preco ) return res.send("Nome e preço são obrigatórios.");
    await pool.query("INSERT INTO pizzas (nome, preco, estoque) VALUES ($1, $2, $3)", [nome, preco, estoque || 0]);
    res.redirect("/dashboard");
});

// ✏️ Atualizar pizza
app.post("/pizzas/update/:id", protect, async (req, res) => {
    const { id } = req.params;
    const { nome, preco, estoque } = req.body;
    await pool.query("UPDATE pizzas SET nome = $1, preco = $2, estoque = $3 WHERE id = $4", [nome, preco, estoque, id]);
    res.redirect("/dashboard");
});

// 🗑️ Excluir pizza 
app.post("/pizzas/delete/:id", protect, async (req, res) => {
    const { id } = req.params;
    await pool.query("DELETE FROM pizzas WHERE id = $1", [id]);
    res.redirect("/dashboard");
});

app.post("/vendas", protect, async (req, res) => {
    const { pizza_id, quantidade } = req.body;
    const usuario_id = req.session.usuario.id;
    await pool.query("INSERT INTO vendas (usuario_id, pizza_id, quantidade) VALUES ($1, $2, $3)", [usuario_id, pizza_id, quantidade]);
    await pool.query("UPDATE pizzas SET estoque = estoque - $1 WHERE id = $2", [quantidade, pizza_id]);
    res.redirect("/dashboard");
});

app.listen(4000 , () => console.log("Servidor rodando na porta 4000"));