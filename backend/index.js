const express = require('express');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
const port = process.env.PORT || 3001;
const JWT_SECRET = 'your-super-secret-key-change-me-in-production';

app.use(cors());
app.use(express.json());

let db;

(async () => {
    db = await open({
        filename: path.join(__dirname, 'database.sqlite'),
        driver: sqlite3.Database
    });

    await db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS projects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            name TEXT NOT NULL,
            description TEXT,
            status TEXT DEFAULT 'Planning',
            owner TEXT,
            due_date TEXT,
            category TEXT DEFAULT 'General',
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER NOT NULL,
            text TEXT NOT NULL,
            is_completed INTEGER DEFAULT 0,
            FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS activity_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            project_id INTEGER,
            action TEXT NOT NULL,
            details TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );
    `);
})();

// Helper to log activity
const logActivity = async (userId, projectId, action, details = null) => {
    try {
        await db.run(
            'INSERT INTO activity_logs (user_id, project_id, action, details) VALUES (?, ?, ?, ?)',
            [userId, projectId, action, details]
        );
    } catch (err) {
        console.error('Failed to log activity:', err);
    }
};

// Middleware to protect routes
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: 'Access denied' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        req.user = user;
        next();
    });
};

// Auth Routes
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await db.run(
            'INSERT INTO users (username, password) VALUES (?, ?)',
            [username, hashedPassword]
        );
        res.status(201).json({ id: result.lastID, username });
    } catch (error) {
        if (error.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: 'Username already exists' });
        }
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const user = await db.get('SELECT * FROM users WHERE username = ?', username);
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }

        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '1h' });
        res.json({ token, user: { id: user.id, username: user.username } });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// GET all projects with tasks and logs
app.get('/api/projects', authenticateToken, async (req, res) => {
    try {
        const projects = await db.all('SELECT * FROM projects WHERE user_id = ?', req.user.id);
        const projectIds = projects.map(p => p.id);
        
        if (projectIds.length === 0) return res.json([]);

        const tasks = await db.all(`SELECT * FROM tasks WHERE project_id IN (${projectIds.join(',')})`);
        const logs = await db.all(`SELECT * FROM activity_logs WHERE project_id IN (${projectIds.join(',')}) ORDER BY timestamp DESC`);
        
        const projectsWithExtras = projects.map(project => ({
            ...project,
            tasks: tasks.filter(task => task.project_id === project.id),
            logs: logs.filter(log => log.project_id === project.id).slice(0, 10) // Last 10 logs
        }));
        
        res.json(projectsWithExtras);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST new project
app.post('/api/projects', authenticateToken, async (req, res) => {
    const { name, description, status, owner, due_date, category } = req.body;
    try {
        const result = await db.run(
            'INSERT INTO projects (user_id, name, description, status, owner, due_date, category) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [req.user.id, name, description, status || 'Planning', owner, due_date, category || 'General']
        );
        await logActivity(req.user.id, result.lastID, 'Project Created', `Project "${name}" was initialized.`);
        res.status(201).json({ id: result.lastID, user_id: req.user.id, name, description, status, owner, due_date, category });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// PUT update project
app.put('/api/projects/:id', authenticateToken, async (req, res) => {
    const { name, description, status, owner, due_date, category } = req.body;
    try {
        const project = await db.get('SELECT * FROM projects WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
        if (!project) return res.status(404).json({ error: 'Project not found' });

        await db.run(
            'UPDATE projects SET name = ?, description = ?, status = ?, owner = ?, due_date = ?, category = ? WHERE id = ?',
            [name, description, status, owner, due_date, category, req.params.id]
        );
        await logActivity(req.user.id, req.params.id, 'Project Updated', `Status changed to ${status}.`);
        res.json({ id: req.params.id, name, description, status, owner, due_date, category });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE project
app.delete('/api/projects/:id', authenticateToken, async (req, res) => {
    try {
        const project = await db.get('SELECT * FROM projects WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
        if (!project) return res.status(404).json({ error: 'Project not found' });

        await db.run('DELETE FROM projects WHERE id = ?', req.params.id);
        // Note: logs will be deleted by ON DELETE CASCADE
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST new task
app.post('/api/projects/:id/tasks', authenticateToken, async (req, res) => {
    const { text } = req.body;
    try {
        const project = await db.get('SELECT * FROM projects WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
        if (!project) return res.status(404).json({ error: 'Project not found' });

        const result = await db.run(
            'INSERT INTO tasks (project_id, text) VALUES (?, ?)',
            [req.params.id, text]
        );
        await logActivity(req.user.id, req.params.id, 'Task Added', `New task: "${text}"`);
        res.status(201).json({ id: result.lastID, project_id: req.params.id, text, is_completed: 0 });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// PUT update task
app.put('/api/tasks/:id', authenticateToken, async (req, res) => {
    const { is_completed } = req.body;
    try {
        const task = await db.get('SELECT * FROM tasks WHERE id = ?', req.params.id);
        if (!task) return res.status(404).json({ error: 'Task not found' });
        
        await db.run(
            'UPDATE tasks SET is_completed = ? WHERE id = ?',
            [is_completed ? 1 : 0, req.params.id]
        );
        await logActivity(req.user.id, task.project_id, 'Task Toggled', `Task "${task.text}" was marked as ${is_completed ? 'completed' : 'incomplete'}.`);
        res.json({ id: req.params.id, is_completed });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE task
app.delete('/api/tasks/:id', authenticateToken, async (req, res) => {
    try {
        const task = await db.get('SELECT * FROM tasks WHERE id = ?', req.params.id);
        if (!task) return res.status(404).json({ error: 'Task not found' });

        await db.run('DELETE FROM tasks WHERE id = ?', req.params.id);
        await logActivity(req.user.id, task.project_id, 'Task Deleted', `Task "${task.text}" was removed.`);
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});
