import { useState, useContext, useEffect } from "react";
import { AuthContext } from "../App";
import api from "../services/api";
import toast from "react-hot-toast";
import { FaCloudUploadAlt, FaBolt, FaLaptopCode, FaTractor, FaCalculator, FaTrash, FaPlus } from "react-icons/fa";

const sectorCards = [
  { value: "energy", label: "Energy", icon: FaBolt, color: "text-yellow-500" },
  { value: "technology", label: "Technology", icon: FaLaptopCode, color: "text-blue-500" },
  { value: "agriculture", label: "Agriculture", icon: FaTractor, color: "text-green-500" },
];

const travelLabels = {
  air_short: "Air, short haul (<300 mi)",
  air_medium: "Air, medium haul",
  air_long: "Air, long haul (≥2300 mi)",
  bus: "Bus",
  rail_intercity: "Rail, intercity",
  rail_commuter: "Rail, commuter",
  rail_transit: "Rail, transit",
};

const previousMonth = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const emptyActivity = {
  naturalGasValue: "",
  naturalGasUnit: "scf",
  distillateFuelOil: "",
  electricityValue: "",
  electricityUnit: "kWh",
  gridFactor: "",
  trips: [],
  diesel: "",
  nitrogenFertilizer: "",
};

function buildActivityData(sector, a) {
  const n = (v) => (v === "" ? 0 : Number(v));
  if (sector === "energy") {
    return { naturalGas: { value: n(a.naturalGasValue), unit: a.naturalGasUnit }, distillateFuelOil: n(a.distillateFuelOil) };
  }
  if (sector === "technology") {
    const electricity = { value: n(a.electricityValue), unit: a.electricityUnit };
    if (a.gridFactor !== "") electricity.gridFactorKgPerKwh = Number(a.gridFactor);
    return { electricity, businessTravel: a.trips.map((t) => ({ mode: t.mode, passengerMiles: n(t.passengerMiles) })) };
  }
  return { diesel: n(a.diesel), nitrogenFertilizer: n(a.nitrogenFertilizer) };
}

const fmtT = (kg) => (kg / 1000).toLocaleString(undefined, { maximumFractionDigits: 3 });

function SubmitCarbonPage() {
  const { user } = useContext(AuthContext);
  const [form, setForm] = useState({
    title: "",
    description: "",
    sector: user?.sector || "energy",
    period: previousMonth(),
    supersedes: "",
  });
  const [activity, setActivity] = useState(emptyActivity);
  const [preview, setPreview] = useState(null);
  const [defaults, setDefaults] = useState(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submissions, setSubmissions] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    api.get("/submissions/sectors").then(({ data }) => setDefaults(data)).catch(() => {});
  }, []);

  useEffect(() => setPreview(null), [form.sector, activity]);

  const setA = (field) => (e) => setActivity({ ...activity, [field]: e.target.value });

  const loadSubmissions = async () => {
    try {
      const { data } = await api.get("/submissions");
      setSubmissions(data);
      setShowHistory(true);
    } catch (err) {
      toast.error("Failed to load submissions");
    }
  };

  const handleCalculate = async () => {
    try {
      const { data } = await api.post("/submissions/calculate", {
        sector: form.sector,
        activityData: buildActivityData(form.sector, activity),
      });
      setPreview(data);
    } catch (err) {
      toast.error(err.response?.data?.error || "Calculation failed");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("title", form.title);
      formData.append("description", form.description);
      formData.append("sector", form.sector);
      formData.append("period", form.period);
      if (form.supersedes) formData.append("supersedes", form.supersedes);
      formData.append("activityData", JSON.stringify(buildActivityData(form.sector, activity)));
      files.forEach((file) => formData.append("proofs", file));

      const { data } = await api.post("/submissions", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      toast.success(`Report submitted: ${fmtT(data.calculatedEmissionKg)} tCO₂e. Awaiting audit.`);
      setForm({ ...form, title: "", description: "", supersedes: "" });
      setActivity(emptyActivity);
      setFiles([]);
    } catch (err) {
      toast.error(err.response?.data?.error || "Submission failed");
    } finally {
      setLoading(false);
    }
  };

  const statusBadge = (status) => ({ pending: "badge-yellow", verified: "badge-green", rejected: "badge-red" }[status] || "");

  const labelCls = "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5";
  const tolerancePct = defaults?.sectors?.[form.sector]?.tolerance;

  return (
    <div className="page-container space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Submit Emissions Report</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">
            Enter one month of activity data. Emissions are calculated with EPA GHG Emission Factors Hub factors.
          </p>
        </div>
        <button onClick={loadSubmissions} className="btn-secondary" id="view-history-btn">
          My Reports
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2">
          <form onSubmit={handleSubmit} className="card p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Report Title</label>
                <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="input-field" placeholder="e.g., Plant A monthly report" required id="submission-title" />
              </div>
              <div>
                <label className={labelCls}>Reporting Month</label>
                <input type="month" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} className="input-field" required id="submission-period" />
              </div>
            </div>

            <div>
              <label className={labelCls}>Notes</label>
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input-field min-h-[80px] resize-y" placeholder="Sites covered, data sources (utility bills, fuel invoices)..." id="submission-description" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Sector</label>
              <div className="grid grid-cols-3 gap-3">
                {sectorCards.map((s) => (
                  <button key={s.value} type="button" onClick={() => setForm({ ...form, sector: s.value })}
                    className={`p-4 rounded-xl border-2 transition-all text-center ${form.sector === s.value ? "border-primary-500 bg-primary-50 dark:bg-primary-900/20" : "border-gray-200 dark:border-dark-700 hover:border-gray-300 dark:hover:border-dark-600"}`}>
                    <s.icon className={`text-2xl mx-auto mb-2 ${s.color}`} />
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Sector activity fields (Table II) */}
            {form.sector === "energy" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Natural Gas Consumption</label>
                  <div className="flex gap-2">
                    <input type="number" min="0" step="any" value={activity.naturalGasValue} onChange={setA("naturalGasValue")} className="input-field" required id="natural-gas" />
                    <select value={activity.naturalGasUnit} onChange={setA("naturalGasUnit")} className="input-field w-28">
                      <option value="scf">scf</option>
                      <option value="mmBtu">mmBtu</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Distillate Fuel Oil (gallons)</label>
                  <input type="number" min="0" step="any" value={activity.distillateFuelOil} onChange={setA("distillateFuelOil")} className="input-field" required id="distillate-fuel-oil" />
                </div>
              </div>
            )}

            {form.sector === "technology" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Electricity Usage</label>
                    <div className="flex gap-2">
                      <input type="number" min="0" step="any" value={activity.electricityValue} onChange={setA("electricityValue")} className="input-field" required id="electricity" />
                      <select value={activity.electricityUnit} onChange={setA("electricityUnit")} className="input-field w-28">
                        <option value="kWh">kWh</option>
                        <option value="MWh">MWh</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Grid Factor (kg CO₂e/kWh)</label>
                    <input type="number" min="0" step="any" value={activity.gridFactor} onChange={setA("gridFactor")} className="input-field" placeholder={defaults ? `default ${defaults.defaultGridFactorKgPerKwh}` : ""} id="grid-factor" />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Business Travel (passenger-miles)</label>
                  {activity.trips.map((t, i) => (
                    <div key={i} className="flex gap-2 mb-2">
                      <select value={t.mode} onChange={(e) => { const trips = [...activity.trips]; trips[i] = { ...t, mode: e.target.value }; setActivity({ ...activity, trips }); }} className="input-field">
                        {Object.entries(travelLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                      <input type="number" min="0" step="any" value={t.passengerMiles} onChange={(e) => { const trips = [...activity.trips]; trips[i] = { ...t, passengerMiles: e.target.value }; setActivity({ ...activity, trips }); }} className="input-field" placeholder="passenger-miles" required />
                      <button type="button" className="btn-secondary" onClick={() => setActivity({ ...activity, trips: activity.trips.filter((_, j) => j !== i) })}><FaTrash /></button>
                    </div>
                  ))}
                  <button type="button" className="text-sm text-primary-600 dark:text-primary-400 hover:underline" onClick={() => setActivity({ ...activity, trips: [...activity.trips, { mode: "air_medium", passengerMiles: "" }] })}>
                    <FaPlus className="inline mr-1" /> Add travel
                  </button>
                </div>
              </div>
            )}

            {form.sector === "agriculture" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Diesel Consumption (gallons)</label>
                  <input type="number" min="0" step="any" value={activity.diesel} onChange={setA("diesel")} className="input-field" required id="diesel" />
                </div>
                <div>
                  <label className={labelCls}>Nitrogen Fertiliser Applied (kg N)</label>
                  <input type="number" min="0" step="any" value={activity.nitrogenFertilizer} onChange={setA("nitrogenFertilizer")} className="input-field" required id="nitrogen-fertilizer" />
                </div>
              </div>
            )}

            <div>
              <button type="button" onClick={handleCalculate} className="btn-secondary" id="calculate-btn">
                <FaCalculator className="inline mr-2" /> Calculate Emissions
              </button>
              {preview && (
                <div className="mt-4 p-4 rounded-xl bg-gray-50 dark:bg-dark-900 text-sm">
                  <p className="font-semibold text-gray-900 dark:text-white mb-2">Total: {fmtT(preview.totalKg)} tCO₂e</p>
                  <ul className="space-y-1 text-gray-600 dark:text-gray-400">
                    {preview.breakdown.map((b, i) => (
                      <li key={i}>{b.source}: {b.totalKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg CO₂e</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div>
              <label className={labelCls}>Supporting Evidence (utility bills, invoices)</label>
              <div className="border-2 border-dashed border-gray-300 dark:border-dark-600 rounded-xl p-8 text-center hover:border-primary-500 transition-colors cursor-pointer" onClick={() => document.getElementById("file-input").click()}>
                <FaCloudUploadAlt className="text-4xl text-gray-400 dark:text-gray-500 mx-auto mb-3" />
                <p className="text-sm text-gray-500 dark:text-gray-400">Click to upload</p>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">JPG, PNG, PDF, DOC (max 10MB each, up to 5 files)</p>
                <input type="file" id="file-input" className="hidden" multiple accept=".jpg,.jpeg,.png,.gif,.pdf,.doc,.docx" onChange={(e) => setFiles(Array.from(e.target.files))} />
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
              {loading ? "Submitting..." : "Submit for Audit"}
            </button>
          </form>
        </div>

        <div className="space-y-6">
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-3">How it works</h3>
            <ol className="space-y-3 text-sm text-gray-600 dark:text-gray-400 list-decimal list-inside">
              <li>Enter monthly activity data; ZeroNet calculates E = A × EF × GWP.</li>
              <li>An auditor checks your evidence. The report is verified only if the audited value is within {tolerancePct !== undefined ? `${(tolerancePct * 100).toFixed(1)}%` : "the tolerance"} of the calculated value.</li>
              <li>The audit report's SHA-256 hash is anchored on-chain.</li>
              <li>If you emitted less than your allowance, the surplus is minted as DIO (1 DIO = 1 tCO₂e). A deficit must be offset by retiring DIO before your next report.</li>
            </ol>
          </div>
          {user?.monthlyAllowanceKg !== undefined && (
            <div className="card p-6 bg-gradient-to-br from-primary-600 to-emerald-600 text-white border-0">
              <h3 className="font-semibold mb-2">Your wallet</h3>
              <p className="text-sm text-primary-100">Monthly allowance: {fmtT(user.monthlyAllowanceKg || 0)} tCO₂e</p>
            </div>
          )}
        </div>
      </div>

      {showHistory && (
        <div className="card overflow-hidden">
          <div className="p-6 border-b border-gray-200 dark:border-dark-700">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">My Reports</h2>
          </div>
          {submissions.length === 0 ? (
            <div className="p-8 text-center text-gray-500">No reports yet</div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-dark-700">
              {submissions.map((sub) => (
                <div key={sub._id} className="p-4 hover:bg-gray-50 dark:hover:bg-dark-800/50 transition-colors">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-medium text-gray-900 dark:text-white">{sub.title}</h3>
                      <p className="text-xs text-gray-400 mt-1">
                        {sub.sector} • {sub.period} • calculated {fmtT(sub.calculatedEmissionKg)} tCO₂e
                        {sub.auditedEmissionKg !== undefined && ` • audited ${fmtT(sub.auditedEmissionKg)} tCO₂e`}
                        {sub.creditsIssued > 0 && ` • ${sub.creditsIssued} DIO issued`}
                      </p>
                      {sub.status === "rejected" && (
                        <button type="button" className="text-xs text-primary-600 dark:text-primary-400 hover:underline mt-1"
                          onClick={() => { setForm({ ...form, period: sub.period, sector: sub.sector, supersedes: sub._id, title: `${sub.title} (corrected)` }); window.scrollTo(0, 0); }}>
                          Submit a correction
                        </button>
                      )}
                    </div>
                    <span className={statusBadge(sub.status)}>{sub.status}</span>
                  </div>
                  {(sub.adminNotes || sub.rejectionReason) && (
                    <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-dark-900 p-2 rounded">
                      Auditor: {sub.rejectionReason && `[${sub.rejectionReason}] `}{sub.adminNotes}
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
