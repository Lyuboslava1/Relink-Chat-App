import { useEffect, useState } from "react";
import { Sparkles, FileText, MessageSquareText, PenLine, Copy, Check, X, ArrowRight, Loader2, Smile, Briefcase, Zap, GraduationCap, Coffee, Heart } from "lucide-react";
import { generateSummary, generateReplies, rewriteMessage } from "../../services/ai.service";
import "./AIAssistant.css";

const styles = [
  { name: "Friendly", icon: Smile },
  { name: "Professional", icon: Briefcase },
  { name: "Short", icon: Zap },
  { name: "Formal", icon: GraduationCap },
  { name: "Casual", icon: Coffee },
  { name: "Empathetic", icon: Heart },
];

const tabs = [
  { id: "summary", label: "Summary", icon: FileText },
  { id: "reply", label: "Reply", icon: MessageSquareText },
  { id: "rewrite", label: "Rewrite", icon: PenLine },
];

const toText = (value) => {
  if (typeof value === "string") return value;
  return (
    value?.result ||
    value?.summary ||
    value?.rewritten ||
    value?.text ||
    value?.message ||
    ""
  );
};

export default function AIAssistant({
  hasActiveChat = true,
  messages = [],
  draft = "",
  onInsertReply = () => {},
  onApplyRewrite = () => {},
  onClose = () => {},
}) {
  const [activeTab, setActiveTab] = useState("summary");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [summary, setSummary] = useState("");
  const [suggestions, setSuggestions] = useState([]);

  const [selectedStyle, setSelectedStyle] = useState("Friendly");
  const [rewriteText, setRewriteText] = useState(draft);
  const [rewritten, setRewritten] = useState("");

  const [copied, setCopied] = useState(null);

  const safeMessages = Array.isArray(messages)
    ? messages
    : Object.values(messages || {});

  useEffect(() => {
    setRewriteText(draft);
  }, [draft]);

  const handleGenerate = async () => {
    setLoading(true);
    setError("");

    try {
      if (activeTab === "summary") {
        if (safeMessages.length === 0) {
          throw new Error("There are no messages to summarize.");
        }
        const result = await generateSummary(safeMessages);
        setSummary(toText(result));
      }

      if (activeTab === "reply") {
        if (safeMessages.length === 0) {
          throw new Error("There are no messages for reply suggestions.");
        }
        const result = await generateReplies(safeMessages);
        const list = Array.isArray(result)
          ? result
          : Array.isArray(result?.suggestions)
          ? result.suggestions
          : [result];
        setSuggestions(list.map(toText).filter(Boolean));
      }

      if (activeTab === "rewrite") {
        if (!rewriteText.trim()) {
          throw new Error("Please enter a message first.");
        }
        const result = await rewriteMessage(rewriteText, selectedStyle);
        setRewritten(toText(result));
      }
    } catch (err) {
      console.error("AI Assistant error:", err);
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setError("Could not copy text.");
    }
  };

  const changeTab = (tab) => {
    setActiveTab(tab);
    setError("");
  };

  if (!hasActiveChat) return null;

  return (
    <div className="ai-overlay">
      <aside className="ai-panel">
        <div className="ai-header">
          <div className="ai-brand">
            <div className="ai-logo">
              <Sparkles size={20} />
            </div>

            <div>
              <h2>AI Assistant</h2>
              <span>Your smart chat companion</span>
            </div>
          </div>

          <button
            className="ai-close"
            onClick={onClose}
            aria-label="Close AI Assistant"
          >
            <X size={19} />
          </button>
        </div>

        <div className="ai-tabs">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`ai-tab ${activeTab === id ? "active" : ""}`}
              onClick={() => changeTab(id)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>

        <div className="ai-content">
          {activeTab === "summary" && (
            <div className="ai-section">
              <div className="ai-section-icon blue">
                <FileText size={22} />
              </div>

              <h3>Conversation Summary</h3>

              <p className="ai-description">
                Get a quick overview of your conversation and discover the
                most important details.
              </p>

              {summary ? (
                <div className="ai-result">
                  <div className="ai-result-header">
                    <span>AI Summary</span>
                    <Sparkles size={15} />
                  </div>

                  <p>{summary}</p>

                  <button
                    className="ai-secondary-btn"
                    onClick={() => handleCopy(summary, "summary")}
                  >
                    {copied === "summary" ? (
                      <Check size={15} />
                    ) : (
                      <Copy size={15} />
                    )}
                    {copied === "summary" ? "Copied" : "Copy summary"}
                  </button>
                </div>
              ) : (
                <div className="ai-placeholder">
                  <FileText size={30} />
                  <p>Your summary will appear here.</p>
                </div>
              )}
            </div>
          )}

          {activeTab === "reply" && (
            <div className="ai-section">
              <div className="ai-section-icon green">
                <MessageSquareText size={22} />
              </div>

              <h3>Reply Suggestions</h3>

              <p className="ai-description">
                Get smart reply ideas based on the conversation.
              </p>

              {suggestions.length > 0 ? (
                <div className="ai-suggestions">
                  {suggestions.map((text, index) => (
                    <div className="ai-suggestion" key={index}>
                      <p>{text}</p>

                      <div className="ai-suggestion-actions">
                        <button
                          onClick={() => handleCopy(text, index)}
                          className="ai-icon-btn"
                          title="Copy"
                        >
                          {copied === index ? (
                            <Check size={16} />
                          ) : (
                            <Copy size={16} />
                          )}
                        </button>

                        <button
                          onClick={() => onInsertReply(text)}
                          className="ai-use-btn"
                        >
                          Use reply <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ai-placeholder">
                  <MessageSquareText size={30} />
                  <p>AI reply suggestions will appear here.</p>
                </div>
              )}
            </div>
          )}

          {activeTab === "rewrite" && (
            <div className="ai-section">
              <div className="ai-section-icon orange">
                <PenLine size={22} />
              </div>

              <h3>Rewrite Message</h3>

              <p className="ai-description">
                Improve your message and choose the tone that fits.
              </p>

              <label className="ai-label" htmlFor="ai-rewrite-text">
                Your message
              </label>

              <textarea
                id="ai-rewrite-text"
                className="ai-textarea"
                value={rewriteText}
                onChange={(e) => setRewriteText(e.target.value)}
                placeholder="Write something..."
              />

              <span className="ai-label">Choose a tone</span>

              <div className="ai-styles">
                {styles.map(({ name, icon: Icon }) => (
                  <button
                    key={name}
                    type="button"
                    className={`ai-style ${
                      selectedStyle === name ? "selected" : ""
                    }`}
                    onClick={() => setSelectedStyle(name)}
                  >
                    <Icon size={15} />
                    {name}
                  </button>
                ))}
              </div>

              {rewritten && (
                <div className="ai-result">
                  <div className="ai-result-header">
                    <span>Improved message</span>
                    <Sparkles size={15} />
                  </div>

                  <p>{rewritten}</p>

                  <div className="ai-result-actions">
                    <button
                      className="ai-secondary-btn"
                      onClick={() => handleCopy(rewritten, "rewrite")}
                    >
                      {copied === "rewrite" ? (
                        <Check size={15} />
                      ) : (
                        <Copy size={15} />
                      )}
                      {copied === "rewrite" ? "Copied" : "Copy"}
                    </button>

                    <button
                      className="ai-use-btn"
                      onClick={() => onApplyRewrite(rewritten)}
                    >
                      Use message <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="ai-error" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="ai-footer">
          <button
            className="ai-generate-btn"
            onClick={handleGenerate}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 size={17} className="ai-spinner" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles size={17} />
                {activeTab === "summary" && "Generate Summary"}
                {activeTab === "reply" && "Generate Replies"}
                {activeTab === "rewrite" && "Rewrite with AI"}
              </>
            )}
          </button>

          <span className="ai-disclaimer">
            <Sparkles size={12} />
            AI-generated content may not always be accurate.
          </span>
        </div>
      </aside>
    </div>
  );
}
