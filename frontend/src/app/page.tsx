"use client";
import { useState, useEffect, useCallback, useRef } from "react";

interface Task {
  id: number;
  title: string;
  is_completed: boolean;
  ai_tip: string;
  created_at?: string;
}

interface ApiError {
  detail?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TASK_LIMIT = 100;

export default function Home() {
  const [taskTitle, setTaskTitle] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchTasks = useCallback(async () => {
    try {
      setIsFetching(true);
      setError(null);
      
      const res = await fetch(`${API_URL}/tasks?limit=${TASK_LIMIT}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: Failed to fetch tasks`);
      }

      const data: Task[] = await res.json();
      setTasks(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch tasks";
      setError(message);
      console.error("Fetch tasks error:", err);
    } finally {
      setIsFetching(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const addTask = useCallback(async () => {
    const trimmedTitle = taskTitle.trim();

    if (!trimmedTitle) {
      setError("Task title cannot be empty");
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const res = await fetch(`${API_URL}/tasks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: trimmedTitle }),
      });

      if (!res.ok) {
        const errorData: ApiError = await res.json();
        throw new Error(errorData.detail || "Failed to create task");
      }

      const newTask: Task = await res.json();
      setTasks((prev) => [newTask, ...prev]);
      setTaskTitle("");
      inputRef.current?.focus();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to add task";
      setError(message);
      console.error("Add task error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [taskTitle]);

  const deleteTask = useCallback(async (id: number) => {
    try {
      setDeletingId(id);
      setError(null);

      const res = await fetch(`${API_URL}/tasks/${id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: Failed to delete task`);
      }

      setTasks((prev) => prev.filter((task) => task.id !== id));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete task";
      setError(message);
      console.error("Delete task error:", err);
    } finally {
      setDeletingId(null);
    }
  }, []);

  const handleKeyPress = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !isLoading && taskTitle.trim()) {
        e.preventDefault();
        addTask();
      }
    },
    [addTask, isLoading, taskTitle]
  );

  const clearError = useCallback(() => setError(null), []);

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 p-4 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-6 sm:space-y-8">
        {/* Header Section */}
        <header className="text-center py-8 sm:py-10">
          <h1 className="text-3xl sm:text-4xl font-black bg-linear-to-r from-blue-500 to-cyan-400 bg-clip-text text-transparent">
            AI Task Manager
          </h1>
          <p className="text-neutral-400 text-sm mt-2">
            Organize your tasks with AI-powered insights
          </p>
        </header>

        {/* Error Message */}
        {error && (
          <div
            className="bg-red-900/20 border border-red-700/50 text-red-200 px-4 py-3 rounded-lg flex items-center justify-between"
            role="alert"
            aria-live="polite"
          >
            <div>
              <p className="font-semibold text-sm">Error</p>
              <p className="text-xs sm:text-sm">{error}</p>
            </div>
            <button
              onClick={clearError}
              className="text-red-300 hover:text-red-100 transition-colors ml-4"
              aria-label="Dismiss error"
            >
              ✕
            </button>
          </div>
        )}

        {/* Input Section */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addTask();
          }}
          className="flex gap-2"
        >
          <input
            ref={inputRef}
            className="flex-1 bg-neutral-900 border border-neutral-800 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="What's on your mind?"
            aria-label="Task title input"
            disabled={isLoading || isFetching}
            autoComplete="off"
            maxLength={500}
          />
          <button
            type="submit"
            disabled={isLoading || !taskTitle.trim() || isFetching}
            className="bg-blue-600 hover:bg-blue-500 disabled:hover:bg-blue-600 disabled:bg-blue-700 px-4 sm:px-6 py-3 rounded-lg font-bold transition-all disabled:opacity-50 whitespace-nowrap"
            aria-label={isLoading ? "Adding task" : "Add task"}
          >
            {isLoading ? "Adding..." : "Add"}
          </button>
        </form>

        {/* Tasks List */}
        <section className="grid gap-3 sm:gap-4" aria-label="Tasks list">
          {isFetching && (
            <div className="text-center text-neutral-400 py-8">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-r-transparent"></div>
              <p className="mt-2">Loading tasks...</p>
            </div>
          )}

          {!isFetching && tasks.length === 0 && !error && (
            <div className="text-center text-neutral-400 py-8">
              <p className="text-lg">No tasks yet.</p>
              <p className="text-sm">Create one to get started!</p>
            </div>
          )}

          {tasks.map((task) => (
            <article
              key={task.id}
              className="bg-neutral-900 border border-neutral-800 p-4 rounded-xl flex justify-between items-start gap-4 group transition-all hover:border-neutral-700 hover:bg-neutral-800/50"
            >
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-base sm:text-lg wrap-break-word">
                  {task.title}
                </h3>
                <p className="text-xs sm:text-sm text-cyan-400 italic mt-1 flex items-center gap-1">
                  <span>💡</span>
                  <span>{task.ai_tip}</span>
                </p>
                {task.created_at && (
                  <p className="text-xs text-neutral-500 mt-2">
                    {new Date(task.created_at).toLocaleDateString()}
                  </p>
                )}
              </div>
              <button
                onClick={() => deleteTask(task.id)}
                disabled={deletingId === task.id}
                className="text-neutral-600 hover:text-red-500 transition-colors p-2 rounded hover:bg-neutral-800 shrink-0 disabled:opacity-50"
                aria-label={`Delete task: ${task.title}`}
              >
                {deletingId === task.id ? "..." : "✕"}
              </button>
            </article>
          ))}
        </section>

        {/* Footer Info */}
        {tasks.length > 0 && !isFetching && (
          <div className="text-center text-xs sm:text-sm text-neutral-500 pt-4">
            {tasks.length} task{tasks.length !== 1 ? "s" : ""} total
          </div>
        )}
      </div>
    </main>
  );
}