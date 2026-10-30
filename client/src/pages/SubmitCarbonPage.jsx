import { useState, useContext } from "react";
import { AuthContext } from "../App";
import api from "../services/api";
import toast from "react-hot-toast";
import { FaCloudUploadAlt, FaTree, FaSolarPanel, FaWind, FaPlus } from "react-icons/fa";

const carbonTypes = [
  { value: "tree_plantation", label: "Tree Plantation", icon: FaTree, color: "text-green-500" },
  { value: "solar_project", label: "Solar Project", icon: FaSolarPanel, color: "text-yellow-500" },
  { value: "wind_project", label: "Wind Project", icon: FaWind, color: "text-blue-500" },
  { value: "other", label: "Other", icon: FaPlus, color: "text-gray-500" },
];

function SubmitCarbonPage() {
  const { user } = useContext(AuthContext);
  const [form, setForm] = useState({
    title: "",
    description: "",
    carbonType: "tree_plantation",
    estimatedCarbonUnits: "",
  });
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submissions, setSubmissions] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  const loadSubmissions = async () => {
    try {
      const { data } = await api.get("/submissions");
      setSubmissions(data);
      setShowHistory(true);
    } catch (err) {
      toast.error("Failed to load submissions");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.estimatedCarbonUnits || form.estimatedCarbonUnits < 1) {
      return toast.error("Carbon units must be at least 1");
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("title", form.title);
      formData.append("description", form.description);
      formData.append("carbonType", form.carbonType);
      formData.append("estimatedCarbonUnits", form.estimatedCarbonUnits);
      files.forEach((file) => formData.append("proofs", file));

      await api.post("/submissions", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      toast.success("Submission created! Awaiting admin review.");
      setForm({ title: "", description: "", carbonType: "tree_plantation", estimatedCarbonUnits: "" });
      setFiles([]);
    } catch (err) {
      toast.error(err.response?.data?.error || "Submission failed");
    } finally {
      setLoading(false);
    }
  };

  const statusBadge = (status) => {
    const map = {
      pending: "badge-yellow",
      approved: "badge-green",
      rejected: "badge-red",
    };
    return map[status] || "";
  };

  return (
    <div className="page-container space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Submit Carbon Proof</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">
            Submit proof of your carbon absorption projects to earn DIOXIDE tokens
          </p>
        </div>
        <button onClick={loadSubmissions} className="btn-secondary" id="view-history-btn">
          My Submissions
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Submission Form */}
        <div className="lg:col-span-2">
          <form onSubmit={handleSubmit} className="card p-6 space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Project Title</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="input-field"
                placeholder="e.g., Urban Tree Planting Initiative"
                required
                id="submission-title"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Description</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="input-field min-h-[120px] resize-y"
                placeholder="Describe your carbon absorption project in detail..."
                required
                id="submission-description"
              />
            </div>

            {/* Carbon Type Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Project Type</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {carbonTypes.map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    onClick={() => setForm({ ...form, carbonType: type.value })}
                    className={`p-4 rounded-xl border-2 transition-all text-center ${
                      form.carbonType === type.value
                        ? "border-primary-500 bg-primary-50 dark:bg-primary-900/20"
                        : "border-gray-200 dark:border-dark-700 hover:border-gray-300 dark:hover:border-dark-600"
                    }`}
                  >
                    <type.icon className={`text-2xl mx-auto mb-2 ${type.color}`} />
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{type.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Estimated Carbon Units
              </label>
              <input
                type="number"
                value={form.estimatedCarbonUnits}
                onChange={(e) => setForm({ ...form, estimatedCarbonUnits: e.target.value })}
                className="input-field"
                placeholder="1 unit = 1 DIOXIDE token"
                min="1"
                required
                id="submission-units"
              />
            </div>

            {/* File Upload */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Proof Documents / Images
              </label>
              <div
                className="border-2 border-dashed border-gray-300 dark:border-dark-600 rounded-xl p-8 text-center hover:border-primary-500 transition-colors cursor-pointer"
                onClick={() => document.getElementById("file-input").click()}
              >
                <FaCloudUploadAlt className="text-4xl text-gray-400 dark:text-gray-500 mx-auto mb-3" />
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Click to upload or drag and drop
                </p>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                  JPG, PNG, PDF, DOC (max 10MB each, up to 5 files)
                </p>
                <input
                  type="file"
                  id="file-input"
                  className="hidden"
                  multiple
                  accept=".jpg,.jpeg,.png,.gif,.pdf,.doc,.docx"
                  onChange={(e) => setFiles(Array.from(e.target.files))}
                />
              </div>
              {files.length > 0 && (
                <div className="mt-3 space-y-2">
                  {files.map((file, i) => (
                    <div key={i} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-dark-900 rounded-lg">
                      <span className="text-sm text-gray-600 dark:text-gray-400 truncate">{file.name}</span>
                      <span className="text-xs text-gray-400">{(file.size / 1024).toFixed(1)} KB</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full" id="submit-carbon-btn">
              {loading ? "Submitting..." : "Submit for Review"}
            </button>
          </form>
        </div>

        {/* Info Panel */}
        <div className="space-y-6">
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-3">How it works</h3>
            <ol className="space-y-3 text-sm text-gray-600 dark:text-gray-400">
              <li className="flex gap-3">
                <span className="w-6 h-6 bg-primary-100 dark:bg-primary-900/30 rounded-full flex items-center justify-center text-primary-600 dark:text-primary-400 font-bold text-xs flex-shrink-0">1</span>
                Submit proof of your carbon absorption project
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 bg-primary-100 dark:bg-primary-900/30 rounded-full flex items-center justify-center text-primary-600 dark:text-primary-400 font-bold text-xs flex-shrink-0">2</span>
                Admin reviews and verifies your submission
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 bg-primary-100 dark:bg-primary-900/30 rounded-full flex items-center justify-center text-primary-600 dark:text-primary-400 font-bold text-xs flex-shrink-0">3</span>
                DIOXIDE tokens are minted to your wallet
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 bg-primary-100 dark:bg-primary-900/30 rounded-full flex items-center justify-center text-primary-600 dark:text-primary-400 font-bold text-xs flex-shrink-0">4</span>
                Trade or burn tokens to offset carbon
              </li>
            </ol>
          </div>

          <div className="card p-6 bg-gradient-to-br from-primary-600 to-emerald-600 text-white border-0">
            <h3 className="font-semibold mb-2">🌱 Carbon Unit Rates</h3>
            <ul className="space-y-1 text-sm text-primary-100">
              <li>🌳 1 tree planted ≈ 10 DIO</li>
              <li>☀️ 1 kW solar ≈ 50 DIO</li>
              <li>💨 1 kW wind ≈ 40 DIO</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Submission History */}
      {showHistory && (
        <div className="card overflow-hidden">
          <div className="p-6 border-b border-gray-200 dark:border-dark-700">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">My Submissions</h2>
          </div>
          {submissions.length === 0 ? (
            <div className="p-8 text-center text-gray-500">No submissions yet</div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-dark-700">
              {submissions.map((sub) => (
                <div key={sub._id} className="p-4 hover:bg-gray-50 dark:hover:bg-dark-800/50 transition-colors">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-medium text-gray-900 dark:text-white">{sub.title}</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{sub.description.substring(0, 100)}...</p>
                      <p className="text-xs text-gray-400 mt-2">
                        {sub.estimatedCarbonUnits} units • {new Date(sub.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span className={statusBadge(sub.status)}>{sub.status}</span>
                  </div>
                  {sub.adminNotes && (
                    <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-dark-900 p-2 rounded">
                      Admin: {sub.adminNotes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default SubmitCarbonPage;
