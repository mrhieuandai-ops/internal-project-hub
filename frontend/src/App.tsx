import { useState, useEffect } from 'react'
import axios from 'axios'
import './App.css'

interface Task {
  id: number;
  project_id: number;
  text: string;
  is_completed: number;
}

interface ActivityLog {
  id: number;
  action: string;
  details: string;
  timestamp: string;
}

interface Project {
  id?: number;
  name: string;
  description: string;
  status: string;
  owner: string;
  due_date?: string;
  category?: string;
  tasks?: Task[];
  logs?: ActivityLog[];
}

interface User {
  id: number;
  username: string;
}

const API_URL = 'http://localhost:3001/api'

const CATEGORIES = ['General', 'Marketing', 'Engineering', 'HR', 'Finance', 'Operations', 'Sales'];

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'))
  const [isLogin, setIsLogin] = useState(true)
  const [authFormData, setAuthFormData] = useState({ username: '', password: '' })
  
  const [projects, setProjects] = useState<Project[]>([])
  const [formData, setFormData] = useState<Project>({
    name: '',
    description: '',
    status: 'Planning',
    owner: '',
    due_date: '',
    category: 'General'
  })
  const [isEditing, setIsEditing] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [newTaskText, setNewTaskText] = useState<{ [key: number]: string }>({})
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [expandedLogs, setExpandedLogs] = useState<{ [key: number]: boolean }>({})

  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
      fetchProjects()
    } else {
      delete axios.defaults.headers.common['Authorization']
      setProjects([])
    }
  }, [token])

  const fetchProjects = async () => {
    try {
      const response = await axios.get(`${API_URL}/projects`)
      setProjects(response.data)
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        handleLogout()
      }
      console.error('Error fetching projects:', error)
    }
  }

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const endpoint = isLogin ? 'login' : 'register'
      const response = await axios.post(`${API_URL}/${endpoint}`, authFormData)
      
      if (isLogin) {
        const { token, user } = response.data
        localStorage.setItem('token', token)
        setToken(token)
        setUser(user)
      } else {
        alert('Registration successful! Please login.')
        setIsLogin(true)
      }
      setAuthFormData({ username: '', password: '' })
    } catch (error: any) {
      alert(error.response?.data?.error || 'Authentication failed')
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('token')
    setToken(null)
    setUser(null)
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (isEditing) {
        await axios.put(`${API_URL}/projects/${isEditing}`, formData)
      } else {
        await axios.post(`${API_URL}/projects`, formData)
      }
      setFormData({ name: '', description: '', status: 'Planning', owner: '', due_date: '', category: 'General' })
      setIsEditing(null)
      setShowForm(false)
      fetchProjects()
    } catch (error) {
      console.error('Error saving project:', error)
    }
  }

  const handleEdit = (project: Project) => {
    setFormData({
      name: project.name,
      description: project.description,
      status: project.status,
      owner: project.owner,
      due_date: project.due_date || '',
      category: project.category || 'General'
    })
    setIsEditing(project.id || null)
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleDelete = async (id: number) => {
    if (window.confirm('Are you sure you want to delete this project?')) {
      try {
        await axios.delete(`${API_URL}/projects/${id}`)
        fetchProjects()
      } catch (error) {
        console.error('Error deleting project:', error)
      }
    }
  }

  const handleAddTask = async (projectId: number) => {
    const text = newTaskText[projectId]
    if (!text?.trim()) return

    try {
      await axios.post(`${API_URL}/projects/${projectId}/tasks`, { text })
      setNewTaskText(prev => ({ ...prev, [projectId]: '' }))
      fetchProjects()
    } catch (error) {
      console.error('Error adding task:', error)
    }
  }

  const handleToggleTask = async (task: Task) => {
    try {
      await axios.put(`${API_URL}/tasks/${task.id}`, {
        is_completed: !task.is_completed
      })
      fetchProjects()
    } catch (error) {
      console.error('Error toggling task:', error)
    }
  }

  const handleDeleteTask = async (taskId: number) => {
    try {
      await axios.delete(`${API_URL}/tasks/${taskId}`)
      fetchProjects()
    } catch (error) {
      console.error('Error deleting task:', error)
    }
  }

  const getStatusClass = (status: string) => {
    return `status-badge status-${status.toLowerCase().replace(' ', '-')}`
  }

  const filteredProjects = projects.filter(project => {
    const matchesSearch = project.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         project.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (project.owner && project.owner.toLowerCase().includes(searchTerm.toLowerCase()))
    const matchesStatus = statusFilter === 'All' || project.status === statusFilter
    const matchesCategory = categoryFilter === 'All' || project.category === categoryFilter
    return matchesSearch && matchesStatus && matchesCategory
  })

  const isOverdue = (dateStr: string) => {
    if (!dateStr) return false
    return new Date(dateStr) < new Date(new Date().setHours(0,0,0,0))
  }

  if (!token) {
    return (
      <div className="container" style={{ maxWidth: '400px', marginTop: '100px' }}>
        <div className="card">
          <h2>{isLogin ? 'Login' : 'Register'}</h2>
          <form onSubmit={handleAuthSubmit}>
            <div className="form-group">
              <label>Username</label>
              <input 
                type="text" 
                value={authFormData.username} 
                onChange={(e) => setAuthFormData({...authFormData, username: e.target.value})}
                required 
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input 
                type="password" 
                value={authFormData.password} 
                onChange={(e) => setAuthFormData({...authFormData, password: e.target.value})}
                required 
              />
            </div>
            <button type="submit" className="btn-primary" style={{ width: '100%' }}>
              {isLogin ? 'Login' : 'Register'}
            </button>
          </form>
          <p style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.875rem' }}>
            {isLogin ? "Don't have an account?" : "Already have an account?"}
            <button 
              onClick={() => setIsLogin(!isLogin)}
              style={{ background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', marginLeft: '0.5rem' }}
            >
              {isLogin ? 'Register' : 'Login'}
            </button>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="container">
      <header>
        <div>
          <h1>Project Hub</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', margin: 0 }}>
            Welcome back! <button onClick={handleLogout} style={{ background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', padding: 0 }}>Logout</button>
          </p>
        </div>
        <button className="btn-primary" onClick={() => {
          setShowForm(!showForm)
          if (showForm) {
            setFormData({ name: '', description: '', status: 'Planning', owner: '', due_date: '', category: 'General' })
            setIsEditing(null)
          }
        }}>
          {showForm ? 'Cancel' : 'New Project'}
        </button>
      </header>

      {!showForm && (
        <div className="card" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '2rem', padding: '1rem' }}>
          <div style={{ flex: '1 1 300px' }}>
            <input 
              type="text" 
              placeholder="Search projects..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ marginBottom: 0 }}
            />
          </div>
          <div style={{ width: '160px' }}>
            <select 
              value={statusFilter} 
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ marginBottom: 0 }}
            >
              <option value="All">All Statuses</option>
              <option value="Planning">Planning</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
          <div style={{ width: '160px' }}>
            <select 
              value={categoryFilter} 
              onChange={(e) => setCategoryFilter(e.target.value)}
              style={{ marginBottom: 0 }}
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </div>
        </div>
      )}

      {showForm && (
        <div className="card">
          <h2>{isEditing ? 'Edit Project' : 'Add New Project'}</h2>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Project Name</label>
              <input 
                type="text" 
                name="name" 
                value={formData.name} 
                onChange={handleInputChange} 
                required 
                placeholder="e.g. Q1 Marketing Campaign"
              />
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea 
                name="description" 
                value={formData.description} 
                onChange={handleInputChange} 
                rows={3}
                placeholder="Briefly describe the project goals..."
              ></textarea>
            </div>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <div className="form-group" style={{ flex: 1 }}>
                <label>Status</label>
                <select name="status" value={formData.status} onChange={handleInputChange}>
                  <option value="Planning">Planning</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label>Category</label>
                <select name="category" value={formData.category} onChange={handleInputChange}>
                  {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label>Due Date</label>
                <input 
                  type="date" 
                  name="due_date" 
                  value={formData.due_date} 
                  onChange={handleInputChange} 
                />
              </div>
            </div>
            <div className="form-group">
              <label>Owner</label>
              <input 
                type="text" 
                name="owner" 
                value={formData.owner} 
                onChange={handleInputChange} 
                placeholder="Project manager name"
              />
            </div>
            <button type="submit" className="btn-primary">
              {isEditing ? 'Update Project' : 'Create Project'}
            </button>
          </form>
        </div>
      )}

      <div className="project-grid">
        {filteredProjects.length === 0 ? (
          <p>{projects.length === 0 ? 'No projects found. Create one to get started!' : 'No projects match your criteria.'}</p>
        ) : (
          filteredProjects.map(project => (
            <div key={project.id} className="card project-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span className={getStatusClass(project.status)}>{project.status}</span>
                  <span className="status-badge" style={{ background: '#f1f5f9', color: '#475569' }}>{project.category || 'General'}</span>
                </div>
                <div className="actions" style={{ display: 'flex', gap: '0.5rem' }}>
                  <button 
                    onClick={() => handleEdit(project)}
                    style={{ background: 'none', border: 'none', color: 'var(--primary-color)', fontSize: '0.875rem', cursor: 'pointer' }}
                  >
                    Edit
                  </button>
                  <button className="btn-danger btn-small" onClick={() => handleDelete(project.id!)}>Delete</button>
                </div>
              </div>
              <h3 style={{ marginTop: 0, marginBottom: '0.5rem' }}>{project.name}</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '1rem' }}>
                {project.description}
              </p>

              {project.due_date && (
                <div style={{ 
                  fontSize: '0.75rem', 
                  marginBottom: '1rem', 
                  color: isOverdue(project.due_date) && project.status !== 'Completed' ? 'var(--danger-color)' : 'var(--text-secondary)',
                  fontWeight: isOverdue(project.due_date) && project.status !== 'Completed' ? '700' : '500'
                }}>
                  Due: {new Date(project.due_date).toLocaleDateString()} {isOverdue(project.due_date) && project.status !== 'Completed' && '(Overdue)'}
                </div>
              )}
              
              <div className="task-section">
                <h4>Checklist</h4>
                <ul className="task-list">
                  {project.tasks?.map(task => (
                    <li key={task.id} className="task-item">
                      <input 
                        type="checkbox" 
                        checked={!!task.is_completed} 
                        onChange={() => handleToggleTask(task)}
                      />
                      <span className={`task-text ${task.is_completed ? 'completed' : ''}`}>
                        {task.text}
                      </span>
                      <button 
                        className="btn-danger btn-small" 
                        style={{ marginLeft: 'auto', padding: '0 4px', border: 'none' }}
                        onClick={() => handleDeleteTask(task.id)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="add-task-form">
                  <input 
                    type="text" 
                    placeholder="New task..." 
                    value={newTaskText[project.id!] || ''}
                    onChange={(e) => setNewTaskText(prev => ({ ...prev, [project.id!]: e.target.value }))}
                    onKeyPress={(e) => e.key === 'Enter' && handleAddTask(project.id!)}
                  />
                  <button className="btn-primary btn-small" onClick={() => handleAddTask(project.id!)}>Add</button>
                </div>
              </div>

              <div className="task-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setExpandedLogs(prev => ({ ...prev, [project.id!]: !prev[project.id!] }))}>
                  <h4>Activity History</h4>
                  <span style={{ fontSize: '0.75rem', color: 'var(--primary-color)' }}>{expandedLogs[project.id!] ? 'Hide' : 'Show'}</span>
                </div>
                {expandedLogs[project.id!] && (
                  <div style={{ maxHeight: '150px', overflowY: 'auto', fontSize: '0.75rem', background: '#f8fafc', padding: '0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
                    {project.logs && project.logs.length > 0 ? (
                      project.logs.map(log => (
                        <div key={log.id} style={{ marginBottom: '0.5rem', paddingBottom: '0.25rem', borderBottom: '1px solid #eef2f6' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{log.action}</div>
                          <div style={{ color: 'var(--text-secondary)' }}>{log.details}</div>
                          <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{new Date(log.timestamp).toLocaleString()}</div>
                        </div>
                      ))
                    ) : (
                      <p style={{ margin: 0, color: 'var(--text-secondary)' }}>No activity recorded yet.</p>
                    )}
                  </div>
                )}
              </div>

              <div className="project-meta" style={{ marginTop: '1rem' }}>
                <span className="owner">Owner: {project.owner || 'Unassigned'}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default App
