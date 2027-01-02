package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/egoist/mygo"
)

// ServerConfig holds the launch configuration parameters for llama-server.
type ServerConfig struct {
	ModelPath      string  `json:"modelPath"`
	ExecutionMode  string  `json:"executionMode,omitempty"` // "gpu", "cpu", "custom"
	Host           string  `json:"host"`
	Port           int     `json:"port"`
	GPULayers      int     `json:"gpuLayers"`
	ContextSize    int     `json:"contextSize"`
	Threads        int     `json:"threads"`
	BatchSize      int     `json:"batchSize"`
	FlashAttention bool    `json:"flashAttention"`
	ExtraArgs      string  `json:"extraArgs"`

	// Advanced Sampling Parameters
	Temperature      float64 `json:"temperature"`
	TopP             float64 `json:"topP"`
	TopK             int     `json:"topK"`
	MinP             float64 `json:"minP"`
	TypicalP         float64 `json:"typicalP"`
	RepeatPenalty    float64 `json:"repeatPenalty"`
	RepeatLastN      int     `json:"repeatLastN"`
	PresencePenalty  float64 `json:"presencePenalty"`
	FrequencyPenalty float64 `json:"frequencyPenalty"`
	MaxPredict       int     `json:"maxPredict"`
	Seed             int     `json:"seed"`

	// Memory & KV Cache
	MicroBatchSize int    `json:"microBatchSize"`
	CacheTypeK     string `json:"cacheTypeK"`
	CacheTypeV     string `json:"cacheTypeV"`
	NoKVOffload    bool   `json:"noKvOffload"`
	MLock          bool   `json:"mlock"`
	NoMMap         bool   `json:"noMmap"`

	// Mixture of Experts (MoE) Streaming & Offloading
	MoeMode      string `json:"moeMode"`      // "auto", "cpu-moe", "n-cpu-moe", "none"
	MoeCpuLayers int    `json:"moeCpuLayers"` // --n-cpu-moe N
	MoeCacheMiB      int     `json:"moeCacheMib"`      // --moe-cache-mib N
	MoeCacheCpuShare float64 `json:"moeCacheCpuShare"` // --moe-cache-cpu-share F (0.0 - 1.0)

	// Concurrency & Server
	ParallelSlots int  `json:"parallelSlots"`
	ContBatching  bool `json:"contBatching"`
	ThreadsHTTP   int  `json:"threadsHttp"`
	ThreadsBatch  int  `json:"threadsBatch"`
	Embedding     bool `json:"embedding"`
	Metrics       bool `json:"metrics"`

	// Multi-GPU & RoPE
	MainGPU      int     `json:"mainGpu"`
	SplitMode    string  `json:"splitMode"`
	RoPEScaling  string  `json:"ropeScaling"`
	RoPEScale    float64 `json:"ropeScale"`
	RoPEFreqBase float64 `json:"ropeFreqBase"`

	// Router Mode (Multi-model dynamic serving)
	RouterMode bool   `json:"routerMode"`
	ModelsDir  string `json:"modelsDir"`

	// Vision & Multimodal Projector
	MMProjPath string `json:"mmprojPath"`

	// Speculative Decoding & Drafter Model (MTP)
	DraftModelPath string `json:"draftModelPath"`
	DraftMaxTokens int    `json:"draftMaxTokens"`
	DraftGPULayers int    `json:"draftGpuLayers"`
	DraftSpecType  string `json:"draftSpecType"`

	// Reasoning & Thinking Settings (DeepSeek-R1, QwQ, etc.)
	ReasoningFormat string `json:"reasoningFormat"`
	ReasoningEffort  string `json:"reasoningEffort"`
	EnableJinja      bool   `json:"enableJinja"`
	PreserveThinking bool   `json:"preserveThinking"`

	// LoRA Adapters
	LoraAdapters []LoraAdapterConfig `json:"loraAdapters"`
}

// LoraAdapterConfig represents a LoRA adapter file, scaling factor, and active state.
type LoraAdapterConfig struct {
	Path    string  `json:"path"`
	Scale   float64 `json:"scale"`
	Enabled bool    `json:"enabled"`
}

// RuntimeLoraInfo describes a dynamically loaded LoRA adapter from llama-server GET /lora-adapters
type RuntimeLoraInfo struct {
	ID    int     `json:"id"`
	Path  string  `json:"path,omitempty"`
	Scale float64 `json:"scale"`
}


// ServerStatus describes the runtime state of the backend.
type ServerStatus struct {
	Running       bool    `json:"running"`
	PID           int     `json:"pid"`
	Host          string  `json:"host"`
	Port          int     `json:"port"`
	ActiveModel   string  `json:"activeModel"`
	UptimeSeconds int64   `json:"uptimeSeconds"`
	TPS           float64 `json:"tps"`
	SlotsTotal    int     `json:"slotsTotal"`
	SlotsBusy     int     `json:"slotsBusy"`
	ErrorMsg      string  `json:"errorMsg,omitempty"`
	HasVision     bool    `json:"hasVision"`
	MMProjPath    string  `json:"mmprojPath,omitempty"`
	LoraCount     int     `json:"loraCount"`
	ExecutionMode string  `json:"executionMode,omitempty"`
	GPULayers     int     `json:"gpuLayers"`
}

type ServerManager struct {
	binDir         string
	backendsDir    string
	appDataDir     string
	cmd            *exec.Cmd
	cfg            ServerConfig
	running        bool
	startTime      time.Time
	mu             sync.Mutex
	logBuffer      []string
	maxLogs        int
	logCallback    func(string)
	statusCallback func(ServerStatus)
	lastError      string
	streamMu       sync.Mutex
	streamCancels  map[string]context.CancelFunc
	helpFlagsMu    sync.Mutex
	helpFlagsCache map[string]string
}

func getDefaultServerConfig() ServerConfig {
	return ServerConfig{
		ExecutionMode:    "gpu",
		Host:             "127.0.0.1",
		Port:             8080,
		GPULayers:        99,
		ContextSize:      8192,
		Threads:          6,
		BatchSize:        512,
		FlashAttention:   true,
		Temperature:      0.7,
		TopP:             0.9,
		TopK:             40,
		MinP:             0.05,
		TypicalP:         1.0,
		RepeatPenalty:    1.1,
		RepeatLastN:      64,
		MaxPredict:       -1,
		Seed:             -1,
		MicroBatchSize:   512,
		CacheTypeK:       "f16",
		CacheTypeV:       "f16",
		MoeMode:          "default",
		ParallelSlots:    1,
		ContBatching:     true,
		RoPEScaling:      "none",
		SplitMode:        "none",
		ReasoningFormat:  "none",
		ReasoningEffort:  "default",
		EnableJinja:      true,
		LoraAdapters:     []LoraAdapterConfig{},
	}
}

func NewServerManager(binDir, appDataDir string, backendsDir ...string) *ServerManager {
	bDir := ""
	if len(backendsDir) > 0 && backendsDir[0] != "" {
		bDir = backendsDir[0]
	} else {
		bDir = filepath.Join(appDataDir, "backends")
	}
	return &ServerManager{
		binDir:        binDir,
		backendsDir:   bDir,
		appDataDir:    appDataDir,
		maxLogs:       1000,
		cfg:           getDefaultServerConfig(),
		streamCancels: make(map[string]context.CancelFunc),
	}
}

func (sm *ServerManager) SetBackendsDir(dir string) {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	sm.backendsDir = dir
}

func (sm *ServerManager) getModelConfigFilePaths(modelPath string) (primaryPath, fallbackPath string) {
	if modelPath == "" {
		return "", ""
	}
	dir := filepath.Dir(modelPath)
	base := filepath.Base(modelPath)
	baseNoExt := strings.TrimSuffix(base, filepath.Ext(base))

	// 1. Primary path alongside the model file (e.g. models/model-name.json)
	primaryPath = filepath.Join(dir, baseNoExt+".json")

	// 2. Fallback path in appDataDir/model_configs/<baseNoExt>.json
	if sm.appDataDir != "" {
		fallbackDir := filepath.Join(sm.appDataDir, "model_configs")
		_ = os.MkdirAll(fallbackDir, 0755)
		fallbackPath = filepath.Join(fallbackDir, baseNoExt+".json")
	}
	return primaryPath, fallbackPath
}

// GetModelConfig retrieves the configuration JSON for a specific model.
func (sm *ServerManager) GetModelConfig(modelPath string) (ServerConfig, error) {
	defaultCfg := getDefaultServerConfig()
	defaultCfg.ModelPath = modelPath

	if modelPath == "" {
		sm.mu.Lock()
		cur := sm.cfg
		sm.mu.Unlock()
		return cur, nil
	}

	primaryPath, fallbackPath := sm.getModelConfigFilePaths(modelPath)

	// Check primary path (<baseNoExt>.json)
	if data, err := os.ReadFile(primaryPath); err == nil {
		var cfg ServerConfig
		if err := json.Unmarshal(data, &cfg); err == nil {
			if cfg.ModelPath == "" {
				cfg.ModelPath = modelPath
			}
			return cfg, nil
		}
	}

	// Check <modelPath>.json (in case of double extension e.g. model.gguf.json)
	if data, err := os.ReadFile(modelPath + ".json"); err == nil {
		var cfg ServerConfig
		if err := json.Unmarshal(data, &cfg); err == nil {
			if cfg.ModelPath == "" {
				cfg.ModelPath = modelPath
			}
			return cfg, nil
		}
	}

	// Check fallback path in AppData
	if fallbackPath != "" {
		if data, err := os.ReadFile(fallbackPath); err == nil {
			var cfg ServerConfig
			if err := json.Unmarshal(data, &cfg); err == nil {
				if cfg.ModelPath == "" {
					cfg.ModelPath = modelPath
				}
				return cfg, nil
			}
		}
	}

	return defaultCfg, nil
}

// DetectModelParameters inspects the GGUF file and extracts its architecture,
// layer count, native context length, embedded sampling parameters, and reasoning template.
func (sm *ServerManager) DetectModelParameters(modelPath string) (*DetectedModelParams, error) {
	if modelPath == "" {
		sm.mu.Lock()
		modelPath = sm.cfg.ModelPath
		sm.mu.Unlock()
	}
	if modelPath == "" {
		return nil, fmt.Errorf("no model path specified")
	}
	return ExtractModelParameters(modelPath)
}

// AutoDetectAndApplyModelConfig extracts parameters from GGUF and merges them into the model's configuration.
// If autoSave is true, it immediately writes the updated configuration to the model's .json file.
func (sm *ServerManager) AutoDetectAndApplyModelConfig(modelPath string, autoSave bool) (ServerConfig, *DetectedModelParams, error) {
	params, err := sm.DetectModelParameters(modelPath)
	if err != nil {
		return ServerConfig{}, nil, err
	}

	cfg, err := sm.GetModelConfig(modelPath)
	if err != nil {
		cfg = getDefaultServerConfig()
		cfg.ModelPath = modelPath
	}

	// Apply detected parameters
	if params.BlockCount > 0 {
		cfg.GPULayers = params.BlockCount
	}
	if params.RecommendedContext > 0 {
		cfg.ContextSize = params.RecommendedContext
	}
	if params.RoPEFreqBase > 0 {
		cfg.RoPEFreqBase = params.RoPEFreqBase
	}
	if params.RoPEScale > 0 {
		cfg.RoPEScale = params.RoPEScale
	}
	if params.Temperature != nil {
		cfg.Temperature = *params.Temperature
	}
	if params.TopP != nil {
		cfg.TopP = *params.TopP
	}
	if params.TopK != nil {
		cfg.TopK = *params.TopK
	}
	if params.MinP != nil {
		cfg.MinP = *params.MinP
	}
	if params.RepeatPenalty != nil {
		cfg.RepeatPenalty = *params.RepeatPenalty
	}
	if params.ReasoningFormat != "" && params.ReasoningFormat != "none" {
		cfg.ReasoningFormat = params.ReasoningFormat
	}
	if params.EnableJinja {
		cfg.EnableJinja = true
	}
	if params.HasMTP && (cfg.DraftSpecType == "" || cfg.DraftSpecType == "none") {
		cfg.DraftSpecType = "draft-mtp"
		if cfg.DraftMaxTokens <= 0 {
			cfg.DraftMaxTokens = 2
		}
	}
	if params.MMProjPath != "" && cfg.MMProjPath == "" {
		cfg.MMProjPath = params.MMProjPath
	}

	if autoSave && modelPath != "" {
		_ = sm.SaveModelConfig(modelPath, cfg)
	}

	return cfg, params, nil
}

// saveModelConfigFile writes the model's configuration into its individual JSON file on disk.
func (sm *ServerManager) saveModelConfigFile(modelPath string, cfg ServerConfig) error {
	if modelPath == "" {
		modelPath = cfg.ModelPath
	}
	if modelPath == "" {
		return fmt.Errorf("no model path specified")
	}
	cfg.ModelPath = modelPath

	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}

	primaryPath, fallbackPath := sm.getModelConfigFilePaths(modelPath)

	var writeErr error
	if primaryPath != "" {
		writeErr = os.WriteFile(primaryPath, data, 0644)
	}

	if fallbackPath != "" {
		_ = os.WriteFile(fallbackPath, data, 0644)
	}

	return writeErr
}

// SaveModelConfig writes the model's configuration into its individual JSON file and updates in-memory config.
func (sm *ServerManager) SaveModelConfig(modelPath string, cfg ServerConfig) error {
	writeErr := sm.saveModelConfigFile(modelPath, cfg)

	sm.mu.Lock()
	sm.cfg = cfg
	sm.mu.Unlock()

	return writeErr
}


func (sm *ServerManager) SetBinDir(dir string) {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	sm.binDir = dir
}

func (sm *ServerManager) SetLogCallback(cb func(string)) {
	sm.mu.Lock()
	sm.logCallback = cb
	sm.mu.Unlock()
}

func (sm *ServerManager) SetStatusCallback(cb func(ServerStatus)) {
	sm.mu.Lock()
	sm.statusCallback = cb
	sm.mu.Unlock()
}

func (sm *ServerManager) GetConfig() ServerConfig {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	return sm.cfg
}

func (sm *ServerManager) SaveConfig(cfg ServerConfig) {
	sm.mu.Lock()
	sm.cfg = cfg
	sm.mu.Unlock()
}

// buildServerEnv returns an environment with binDir (and resolved symlink / driver dirs)
// prepended to PATH, LD_LIBRARY_PATH (Linux), and DYLD_LIBRARY_PATH (macOS).
func buildServerEnv(binDir string) []string {
	var searchDirs []string
	searchDirs = append(searchDirs, binDir)
	if realBinDir, err := filepath.EvalSymlinks(binDir); err == nil && realBinDir != "" && realBinDir != binDir {
		searchDirs = append(searchDirs, realBinDir)
	}

	if runtime.GOOS == "linux" {
		linuxDriverPaths := []string{
			"/usr/local/cuda/lib64",
			"/usr/lib/wsl/lib",
			"/usr/lib/x86_64-linux-gnu",
			"/usr/lib/aarch64-linux-gnu",
			"/opt/rocm/lib",
		}
		for _, p := range linuxDriverPaths {
			if fi, err := os.Stat(p); err == nil && fi.IsDir() {
				searchDirs = append(searchDirs, p)
			}
		}
	}

	env := os.Environ()
	sep := string(os.PathListSeparator)
	searchPrefix := strings.Join(searchDirs, sep)

	pathUpdated := false
	ldUpdated := false
	dyldUpdated := false

	for i, e := range env {
		upper := strings.ToUpper(e)
		if strings.HasPrefix(upper, "PATH=") {
			env[i] = fmt.Sprintf("PATH=%s%s%s", searchPrefix, sep, e[5:])
			pathUpdated = true
		} else if strings.HasPrefix(upper, "LD_LIBRARY_PATH=") {
			env[i] = fmt.Sprintf("LD_LIBRARY_PATH=%s%s%s", searchPrefix, sep, e[16:])
			ldUpdated = true
		} else if strings.HasPrefix(upper, "DYLD_LIBRARY_PATH=") {
			env[i] = fmt.Sprintf("DYLD_LIBRARY_PATH=%s%s%s", searchPrefix, sep, e[18:])
			dyldUpdated = true
		}
	}
	if !pathUpdated {
		env = append(env, fmt.Sprintf("PATH=%s", searchPrefix))
	}
	if !ldUpdated {
		env = append(env, fmt.Sprintf("LD_LIBRARY_PATH=%s", searchPrefix))
	}
	if !dyldUpdated {
		env = append(env, fmt.Sprintf("DYLD_LIBRARY_PATH=%s", searchPrefix))
	}
	env = append(env, fmt.Sprintf("DYLD_FALLBACK_LIBRARY_PATH=%s", searchPrefix))
	return env
}

// serverHelpText returns cached `llama-server --help` output using proper OS library paths.
func (sm *ServerManager) serverHelpText(serverExe string) string {
	if serverExe == "" {
		return ""
	}
	sm.helpFlagsMu.Lock()
	if sm.helpFlagsCache == nil {
		sm.helpFlagsCache = make(map[string]string)
	}
	helpText, cached := sm.helpFlagsCache[serverExe]
	sm.helpFlagsMu.Unlock()

	if !cached {
		binDir := filepath.Dir(serverExe)
		cmd := prepareCmd(exec.Command(serverExe, "--help"))
		cmd.Dir = binDir
		cmd.Env = buildServerEnv(binDir)
		out, _ := cmd.CombinedOutput()
		text := string(out)
		// Only cache if we got real help output (not a transient shared-library loader error)
		if strings.Contains(text, "--host") || strings.Contains(text, "--port") || strings.Contains(text, "usage:") {
			helpText = text
			sm.helpFlagsMu.Lock()
			sm.helpFlagsCache[serverExe] = helpText
			sm.helpFlagsMu.Unlock()
		}
	}
	return helpText
}

// serverSupportsFlag checks (with caching) whether the installed llama-server binary supports a given CLI flag.
func (sm *ServerManager) serverSupportsFlag(serverExe string, flag string) bool {
	if serverExe == "" || flag == "" {
		return false
	}
	return strings.Contains(sm.serverHelpText(serverExe), flag)
}

// BackendCapabilities reports which optional/recent CLI flags the active llama-server binary supports.
type BackendCapabilities struct {
	Installed         bool `json:"installed"`
	CpuMoe            bool `json:"cpuMoe"`
	NCpuMoe           bool `json:"nCpuMoe"`
	MoeCacheMib       bool `json:"moeCacheMib"`
	MoeCacheCpuShare  bool `json:"moeCacheCpuShare"`
	NoKvOffload       bool `json:"noKvOffload"`
	ReasoningPreserve bool `json:"reasoningPreserve"`
}

// generateRouterModelsPresetLocked builds a llama-server --models-preset INI file
// from saved per-model .json configs so LoRA adapters (and mmproj / ctx-size / ngl) load in Router Mode.
func (sm *ServerManager) generateRouterModelsPresetLocked(modelsDir string) (string, int, error) {
	if strings.TrimSpace(modelsDir) == "" {
		return "", 0, nil
	}

	var sections []string
	sectionCount := 0

	_ = filepath.WalkDir(modelsDir, func(p string, d os.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			name := d.Name()
			if name == "backends" || name == "bin" || strings.HasPrefix(name, ".") {
				return filepath.SkipDir
			}
			if rel, relErr := filepath.Rel(modelsDir, p); relErr == nil && strings.Count(filepath.ToSlash(rel), "/") > 3 {
				return filepath.SkipDir
			}
			return nil
		}
		lowName := strings.ToLower(d.Name())
		if !strings.HasSuffix(lowName, ".gguf") || strings.Contains(lowName, "mmproj") {
			return nil
		}
		info, statErr := os.Stat(p)
		if statErr != nil || info.Size() < 1024*1024 {
			return nil
		}

		primary, fallback := sm.getModelConfigFilePaths(p)
		var raw []byte
		if b, readErr := os.ReadFile(primary); readErr == nil {
			raw = b
		} else if b, readErr := os.ReadFile(fallback); readErr == nil {
			raw = b
		}
		if len(raw) == 0 {
			return nil
		}

		var mCfg ServerConfig
		if jsonErr := json.Unmarshal(raw, &mCfg); jsonErr != nil {
			return nil
		}

		var loraPaths []string
		for _, la := range mCfg.LoraAdapters {
			if la.Enabled && strings.TrimSpace(la.Path) != "" {
				if _, err := os.Stat(la.Path); err == nil {
					loraPaths = append(loraPaths, la.Path)
				}
			}
		}

		hasMMProj := false
		if strings.TrimSpace(mCfg.MMProjPath) != "" {
			if _, err := os.Stat(mCfg.MMProjPath); err == nil {
				hasMMProj = true
			}
		}

		// Only emit preset sections for models that actually have LoRAs or mmproj configured
		if len(loraPaths) == 0 && !hasMMProj {
			return nil
		}

		modelID := strings.TrimSuffix(d.Name(), filepath.Ext(d.Name()))
		var lines []string
		lines = append(lines, fmt.Sprintf("[%s]", modelID))
		lines = append(lines, fmt.Sprintf("model = %s", p))
		if len(loraPaths) > 0 {
			// Use lora (not lora-scaled) to avoid Windows drive-letter colon parsing errors
			lines = append(lines, fmt.Sprintf("lora = %s", strings.Join(loraPaths, ",")))
		}
		if hasMMProj {
			lines = append(lines, fmt.Sprintf("mmproj = %s", mCfg.MMProjPath))
		}
		if mCfg.ContextSize > 0 {
			lines = append(lines, fmt.Sprintf("ctx-size = %d", mCfg.ContextSize))
		}
		if mCfg.ExecutionMode == "cpu" {
			lines = append(lines, "n-gpu-layers = 0")
		} else if mCfg.GPULayers > 0 {
			lines = append(lines, fmt.Sprintf("n-gpu-layers = %d", mCfg.GPULayers))
		}
		sections = append(sections, strings.Join(lines, "\n"))
		sectionCount++
		return nil
	})

	if sectionCount == 0 {
		return "", 0, nil
	}

	presetPath := filepath.Join(sm.appDataDir, "router-models-preset.ini")
	content := strings.Join(sections, "\n\n") + "\n"
	if err := os.WriteFile(presetPath, []byte(content), 0644); err != nil {
		return "", 0, err
	}
	return presetPath, sectionCount, nil
}

// GetRouterModels queries the running llama-server /v1/models endpoint to get exact model IDs in Router Mode.
func (sm *ServerManager) GetRouterModels() ([]string, error) {
	sm.mu.Lock()
	host := sm.cfg.Host
	port := sm.cfg.Port
	running := sm.running
	sm.mu.Unlock()

	if !running {
		return nil, fmt.Errorf("server is not running")
	}
	targetHost := host
	if targetHost == "" || targetHost == "0.0.0.0" {
		targetHost = "127.0.0.1"
	}
	client := http.Client{Timeout: 5 * time.Second}
	resp, err := client.Get(fmt.Sprintf("http://%s:%d/v1/models", targetHost, port))
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	var payload struct {
		Data []struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(payload.Data))
	for _, item := range payload.Data {
		if item.ID != "" {
			ids = append(ids, item.ID)
		}
	}
	return ids, nil
}

// GetBackendCapabilities inspects the active llama-server --help output (cached) to dynamically detect supported flags.
func (sm *ServerManager) GetBackendCapabilities() BackendCapabilities {
	sm.mu.Lock()
	binDir := sm.binDir
	sm.mu.Unlock()

	serverExe := filepath.Join(binDir, getServerExeName())
	if _, err := os.Stat(serverExe); err != nil {
		return BackendCapabilities{Installed: false}
	}

	return BackendCapabilities{
		Installed:         true,
		CpuMoe:            sm.serverSupportsFlag(serverExe, "--cpu-moe"),
		NCpuMoe:           sm.serverSupportsFlag(serverExe, "--n-cpu-moe"),
		MoeCacheMib:       sm.serverSupportsFlag(serverExe, "--moe-cache-mib"),
		MoeCacheCpuShare:  sm.serverSupportsFlag(serverExe, "--moe-cache-cpu-share"),
		NoKvOffload:       sm.serverSupportsFlag(serverExe, "--no-kv-offload"),
		ReasoningPreserve: sm.serverSupportsFlag(serverExe, "--reasoning-preserve"),
	}
}

func isKVOrVRAMAllocError(err error, logs string) bool {
	combined := strings.ToLower(err.Error() + " " + logs)
	return strings.Contains(combined, "erroroutofdevicememory") ||
		strings.Contains(combined, "failed to allocate buffer for kv cache") ||
		strings.Contains(combined, "failed to allocate vulkan") ||
		strings.Contains(combined, "cudamalloc failed") ||
		strings.Contains(combined, "out of memory")
}

func (sm *ServerManager) Start(cfg ServerConfig) error {
	err := sm.startOnce(cfg)
	if err == nil {
		return nil
	}

	sm.mu.Lock()
	logTail := strings.Join(sm.logBuffer, "\n")
	sm.mu.Unlock()

	// Auto-adapt on GPU VRAM OOM:
	// 1) For MoE models in Auto mode, try offloading/streaming routed experts via --cpu-moe if supported by the installed llama-server.
	// 2) Otherwise (or if still OOM), retry with KV cache in system RAM (--no-kv-offload).
	isCPU := strings.ToLower(strings.TrimSpace(cfg.ExecutionMode)) == "cpu"
	moeMode := strings.ToLower(strings.TrimSpace(cfg.MoeMode))
	if !isCPU && isKVOrVRAMAllocError(err, logTail) {
		if moeMode == "auto" && cfg.ModelPath != "" {
			if params, pErr := ExtractModelParameters(cfg.ModelPath); pErr == nil && params.IsMoE {
				serverExe := filepath.Join(sm.binDir, getServerExeName())
				if sm.serverSupportsFlag(serverExe, "--cpu-moe") {
					sm.mu.Lock()
					sm.addLogLocked("[Auto-Adapt] MoE model exceeded GPU VRAM; retrying with MoE expert streaming/offload (--cpu-moe)...")
					sm.mu.Unlock()
					adaptedMoE := cfg
					adaptedMoE.MoeMode = "cpu-moe"
					if retryErr := sm.startOnce(adaptedMoE); retryErr == nil {
						return nil
					}
				}
			}
		}
		if !cfg.NoKVOffload {
			sm.mu.Lock()
			sm.addLogLocked("[Auto-Adapt] GPU VRAM exhausted allocating KV cache; retrying with KV cache in system RAM (--no-kv-offload)...")
			sm.mu.Unlock()
			adaptedCfg := cfg
			adaptedCfg.NoKVOffload = true
			if retryErr := sm.startOnce(adaptedCfg); retryErr == nil {
				return nil
			} else {
				return fmt.Errorf("%v (also retried with --no-kv-offload: try lowering Context Size, enabling q8_0 KV Cache, or reducing GPU Layers)", retryErr)
			}
		}
	}

	if isKVOrVRAMAllocError(err, logTail) {
		return fmt.Errorf("%v (GPU VRAM exhausted: try lowering Context Size, enabling q8_0 KV Cache, enabling Keep KV Cache in RAM, or reducing GPU Layers)", err)
	}
	return err
}

func (sm *ServerManager) startOnce(cfg ServerConfig) error {
	exitChan, healthURL, err := sm.startProcess(cfg)
	if err != nil {
		return err
	}

	healthClient := http.Client{Timeout: 250 * time.Millisecond}
	deadline := time.Now().Add(60 * time.Second)
	startedSuccessfully := false

	for time.Now().Before(deadline) {
		select {
		case err := <-exitChan:
			sm.mu.Lock()
			snippet := sm.getLastMeaningfulErrorLocked()
			if snippet == "" {
				snippet = sm.getLastErrorSnippetLocked()
			}
			sm.mu.Unlock()
			return fmt.Errorf("llama-server failed to start (%v). %s", err, snippet)
		case <-time.After(250 * time.Millisecond):
			sm.mu.Lock()
			isRunning := sm.running
			sm.mu.Unlock()
			if !isRunning {
				sm.mu.Lock()
				snippet := sm.getLastMeaningfulErrorLocked()
				if snippet == "" {
					snippet = sm.lastError
				}
				sm.mu.Unlock()
				return fmt.Errorf("llama-server stopped unexpectedly during startup: %s", snippet)
			}

			// Test health endpoint: ONLY HTTP 200 (OK) confirms the server has finished loading and is ready for inferences.
			// HTTP 503 means the server process is alive but still actively loading model weights into memory.
			if resp, err := healthClient.Get(healthURL); err == nil {
				code := resp.StatusCode
				resp.Body.Close()
				if code == http.StatusOK {
					startedSuccessfully = true
					break
				}
			}
		}
		if startedSuccessfully {
			break
		}
	}

	if startedSuccessfully && !cfg.RouterMode {
		go func() {
			time.Sleep(300 * time.Millisecond)
			sm.syncStartupLoraScales(cfg)
		}()
	}

	return nil
}

func (sm *ServerManager) startProcess(cfg ServerConfig) (chan error, string, error) {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	// If a managed server instance is currently running, stop it cleanly first
	if sm.running && sm.cmd != nil && sm.cmd.Process != nil {
		pid := sm.cmd.Process.Pid
		terminateProcessTree(pid)
		sm.running = false
	}

	// Always terminate any lingering / orphaned llama-server processes (zombies from previous runs or crashes)
	// to prevent GPU VRAM exhaustion (cudaMalloc failed: out of memory) and socket port binding conflicts.
	_ = KillZombieProcesses()
	time.Sleep(150 * time.Millisecond)

	serverExe := filepath.Join(sm.binDir, getServerExeName())
	if _, err := os.Stat(serverExe); err != nil {
		// Try resolving active executable from backends directory
		backendsDirs := []string{sm.backendsDir}
		if sm.appDataDir != "" && filepath.Join(sm.appDataDir, "backends") != sm.backendsDir {
			backendsDirs = append(backendsDirs, filepath.Join(sm.appDataDir, "backends"))
		}
		for _, bDir := range backendsDirs {
			if bDir == "" {
				continue
			}
			entries, _ := os.ReadDir(bDir)
			for _, e := range entries {
				if !e.IsDir() {
					continue
				}
				candDir := filepath.Join(bDir, e.Name())
				candExe := filepath.Join(candDir, getServerExeName())
				if _, statErr := os.Stat(candExe); statErr == nil {
					sm.binDir = candDir
					serverExe = candExe
					break
				}
			}
			if _, statErr := os.Stat(serverExe); statErr == nil {
				break
			}
		}
	}
	if _, err := os.Stat(serverExe); err != nil {
		return nil, "", fmt.Errorf("%s not found in %s; please install a backend variant in Releases first", getServerExeName(), sm.binDir)
	}
	if runtime.GOOS != "windows" {
		_ = os.Chmod(serverExe, 0755)
	}
	if runtime.GOOS == "darwin" {
		_ = exec.Command("xattr", "-cr", sm.binDir).Run()
		if realDir, err := filepath.EvalSymlinks(sm.binDir); err == nil && realDir != sm.binDir {
			_ = exec.Command("xattr", "-cr", realDir).Run()
		}
	}

	if !cfg.RouterMode {
		if cfg.ModelPath == "" {
			return nil, "", fmt.Errorf("no model file selected")
		}
		st, err := os.Stat(cfg.ModelPath)
		if err != nil {
			return nil, "", fmt.Errorf("selected model file does not exist: %s", cfg.ModelPath)
		}
		if st.Size() < 1024*1024 {
			return nil, "", fmt.Errorf("selected model file is invalid or empty (%d bytes): %s", st.Size(), cfg.ModelPath)
		}
	} else {
		if cfg.ModelsDir == "" {
			return nil, "", fmt.Errorf("models directory is not configured for Router Mode")
		}
	}

	sm.cfg = cfg
	sm.lastError = ""

	// Automatically save this configuration for the model to its individual JSON file on disk
	if !cfg.RouterMode && cfg.ModelPath != "" {
		_ = sm.saveModelConfigFile(cfg.ModelPath, cfg)
	}


	// Build arguments
	args := []string{
		"--host", cfg.Host,
		"--port", strconv.Itoa(cfg.Port),
		"-c", strconv.Itoa(cfg.ContextSize),
		"-b", strconv.Itoa(cfg.BatchSize),
	}

	// Execution Mode: Pure CPU vs GPU Only vs Custom
	isCPUOnly := cfg.ExecutionMode == "cpu" || (cfg.ExecutionMode != "gpu" && cfg.GPULayers == 0)
	if isCPUOnly {
		args = append(args, "-ngl", "0", "--device", "none")
	} else if cfg.ExecutionMode == "gpu" {
		gpuLayers := cfg.GPULayers
		if gpuLayers <= 0 {
			gpuLayers = 99
		}
		args = append(args, "-ngl", strconv.Itoa(gpuLayers))
	} else {
		gpuLayers := cfg.GPULayers
		if gpuLayers < 0 {
			gpuLayers = 0
		}
		args = append(args, "-ngl", strconv.Itoa(gpuLayers))
	}

	if cfg.RouterMode {
		helpText := sm.serverHelpText(serverExe)
		// Only block Router Mode if --help succeeded and explicitly lacks --models-dir;
		// if --help couldn't be parsed on a platform, pass --models-dir and let llama-server report directly.
		if helpText != "" && !strings.Contains(helpText, "--models-dir") {
			return nil, "", fmt.Errorf("installed llama-server does not support Router Mode (--models-dir). Please update llama.cpp backend in Releases")
		}
		args = append(args, "--models-dir", cfg.ModelsDir)
		if sm.serverSupportsFlag(serverExe, "--models-preset") {
			if presetPath, presetCount, pErr := sm.generateRouterModelsPresetLocked(cfg.ModelsDir); pErr == nil && presetPath != "" && presetCount > 0 {
				args = append(args, "--models-preset", presetPath)
				sm.addLogLocked(fmt.Sprintf("[Router] Applied per-model preset for %d model(s) (LoRAs / mmproj / params): %s", presetCount, presetPath))
			}
		}
	} else {
		args = append(args, "-m", cfg.ModelPath)

		// Vision Projector / Multimodal Encoder (--mmproj)
		if strings.TrimSpace(cfg.MMProjPath) != "" {
			if _, err := os.Stat(cfg.MMProjPath); err == nil {
				args = append(args, "--mmproj", cfg.MMProjPath)
				if isCPUOnly {
					args = append(args, "--mmproj-device", "none")
				}
			}
		}

		// Speculative Decoding & Built-in MTP / External Draft Model (-md)
		hasDraftModel := false
		if strings.TrimSpace(cfg.DraftModelPath) != "" {
			if _, err := os.Stat(cfg.DraftModelPath); err == nil {
				hasDraftModel = true
				args = append(args, "-md", cfg.DraftModelPath)
				if isCPUOnly {
					args = append(args, "--spec-draft-ngl", "0", "--spec-draft-device", "none")
				} else if cfg.DraftGPULayers > 0 {
					args = append(args, "--spec-draft-ngl", strconv.Itoa(cfg.DraftGPULayers))
				}
			}
		}
		if cfg.DraftSpecType != "" && cfg.DraftSpecType != "none" {
			args = append(args, "--spec-type", cfg.DraftSpecType)
		}
		if (hasDraftModel || (cfg.DraftSpecType != "" && cfg.DraftSpecType != "none")) && cfg.DraftMaxTokens > 0 {
			args = append(args, "--spec-draft-n-max", strconv.Itoa(cfg.DraftMaxTokens))
		}
	}

	if cfg.Threads > 0 {
		args = append(args, "-t", strconv.Itoa(cfg.Threads))
	}
	if cfg.FlashAttention {
		args = append(args, "-fa", "auto")
	} else {
		args = append(args, "-fa", "off")
	}

	// Sampling arguments
	if cfg.Temperature > 0 {
		args = append(args, "--temp", strconv.FormatFloat(cfg.Temperature, 'f', 2, 64))
	}
	if cfg.TopP > 0 && cfg.TopP <= 1.0 {
		args = append(args, "--top-p", strconv.FormatFloat(cfg.TopP, 'f', 2, 64))
	}
	if cfg.TopK > 0 {
		args = append(args, "--top-k", strconv.Itoa(cfg.TopK))
	}
	if cfg.MinP > 0 {
		args = append(args, "--min-p", strconv.FormatFloat(cfg.MinP, 'f', 2, 64))
	}
	if cfg.TypicalP > 0 && cfg.TypicalP != 1.0 {
		args = append(args, "--typical", strconv.FormatFloat(cfg.TypicalP, 'f', 2, 64))
	}
	if cfg.RepeatPenalty > 0 {
		args = append(args, "--repeat-penalty", strconv.FormatFloat(cfg.RepeatPenalty, 'f', 2, 64))
	}
	if cfg.RepeatLastN > 0 {
		args = append(args, "--repeat-last-n", strconv.Itoa(cfg.RepeatLastN))
	}
	if cfg.PresencePenalty != 0 {
		args = append(args, "--presence-penalty", strconv.FormatFloat(cfg.PresencePenalty, 'f', 2, 64))
	}
	if cfg.FrequencyPenalty != 0 {
		args = append(args, "--frequency-penalty", strconv.FormatFloat(cfg.FrequencyPenalty, 'f', 2, 64))
	}
	if cfg.MaxPredict > 0 {
		args = append(args, "-n", strconv.Itoa(cfg.MaxPredict))
	} else {
		args = append(args, "-n", "-1")
	}
	if cfg.Seed >= 0 {
		args = append(args, "--seed", strconv.Itoa(cfg.Seed))
	}

	// Memory & KV Cache arguments
	if cfg.MicroBatchSize > 0 {
		args = append(args, "-ub", strconv.Itoa(cfg.MicroBatchSize))
	}
	if cfg.CacheTypeK != "" && cfg.CacheTypeK != "f16" {
		args = append(args, "--cache-type-k", cfg.CacheTypeK)
	}
	if cfg.CacheTypeV != "" && cfg.CacheTypeV != "f16" {
		args = append(args, "--cache-type-v", cfg.CacheTypeV)
	}
	if cfg.NoKVOffload {
		args = append(args, "--no-kv-offload")
	}
	if cfg.MLock {
		args = append(args, "--mlock")
	}
	if cfg.NoMMap {
		args = append(args, "--no-mmap")
	}

	// Mixture of Experts (MoE) Streaming & Offloading (only pass flags supported by the installed llama-server)
	if !isCPUOnly {
		moeMode := strings.ToLower(strings.TrimSpace(cfg.MoeMode))
		if moeMode == "cpu-moe" {
			if sm.serverSupportsFlag(serverExe, "--cpu-moe") {
				args = append(args, "--cpu-moe")
			} else {
				sm.addLogLocked("[Warning] Installed llama-server does not support --cpu-moe; update llama.cpp backend in Releases to use MoE streaming/offloading.")
			}
		} else if moeMode == "n-cpu-moe" && cfg.MoeCpuLayers > 0 {
			if sm.serverSupportsFlag(serverExe, "--n-cpu-moe") {
				args = append(args, "--n-cpu-moe", strconv.Itoa(cfg.MoeCpuLayers))
			} else {
				sm.addLogLocked("[Warning] Installed llama-server does not support --n-cpu-moe; update llama.cpp backend in Releases to use MoE streaming/offloading.")
			}
		}
		if cfg.MoeCacheMiB > 0 && sm.serverSupportsFlag(serverExe, "--moe-cache-mib") {
			args = append(args, "--moe-cache-mib", strconv.Itoa(cfg.MoeCacheMiB))
		}
		if cfg.MoeCacheCpuShare > 0 && sm.serverSupportsFlag(serverExe, "--moe-cache-cpu-share") {
			args = append(args, "--moe-cache-cpu-share", strconv.FormatFloat(cfg.MoeCacheCpuShare, 'f', 2, 64))
		}
	}

	// Concurrency & Server
	if cfg.ParallelSlots > 1 {
		args = append(args, "-np", strconv.Itoa(cfg.ParallelSlots))
	}
	if cfg.ContBatching {
		args = append(args, "-cb")
	}
	if cfg.ThreadsHTTP > 0 {
		args = append(args, "--threads-http", strconv.Itoa(cfg.ThreadsHTTP))
	}
	if cfg.ThreadsBatch > 0 {
		args = append(args, "-tb", strconv.Itoa(cfg.ThreadsBatch))
	}
	if cfg.Embedding {
		args = append(args, "--embedding")
	}
	if cfg.Metrics {
		args = append(args, "--metrics")
	}

	// Multi-GPU & RoPE
	if cfg.MainGPU > 0 {
		args = append(args, "--main-gpu", strconv.Itoa(cfg.MainGPU))
	}
	if cfg.SplitMode != "" && cfg.SplitMode != "none" {
		args = append(args, "--split-mode", cfg.SplitMode)
	}
	if cfg.RoPEScaling != "" && cfg.RoPEScaling != "none" {
		args = append(args, "--rope-scaling", cfg.RoPEScaling)
	}
	if cfg.RoPEScale > 0 {
		args = append(args, "--rope-scale", strconv.FormatFloat(cfg.RoPEScale, 'f', 4, 64))
	}
	if cfg.RoPEFreqBase > 0 {
		args = append(args, "--rope-freq-base", strconv.FormatFloat(cfg.RoPEFreqBase, 'f', 2, 64))
	}

	if strings.TrimSpace(cfg.ExtraArgs) != "" {
		extraParts := strings.Fields(cfg.ExtraArgs)
		args = append(args, extraParts...)
	}

	// Reasoning & Thinking model arguments (DeepSeek-R1, QwQ, etc.)
	// LoRA Adapters: Use --lora to avoid Windows drive-letter colon parsing bugs with --lora-scaled (FNAME:SCALE)
	if !cfg.RouterMode && len(cfg.LoraAdapters) > 0 {
		var loraPaths []string
		for _, la := range cfg.LoraAdapters {
			if la.Enabled && strings.TrimSpace(la.Path) != "" {
				if _, err := os.Stat(la.Path); err == nil {
					loraPaths = append(loraPaths, la.Path)
				}
			}
		}
		if len(loraPaths) > 0 {
			args = append(args, "--lora", strings.Join(loraPaths, ","))
		}
	}

	if cfg.EnableJinja {
		args = append(args, "--jinja")
	}
	if cfg.ReasoningFormat != "" && cfg.ReasoningFormat != "none" {
		args = append(args, "--reasoning-format", cfg.ReasoningFormat)
	}
	if cfg.ReasoningEffort != "" && cfg.ReasoningEffort != "default" && cfg.ReasoningEffort != "auto" {
		args = append(args, "--reasoning-effort", cfg.ReasoningEffort)
	}
	if cfg.PreserveThinking {
		args = append(args, "--chat-template-kwargs", `{"preserve_thinking":true}`)
	}

	cmd := prepareCmd(exec.Command(serverExe, args...))
	cmd.Dir = sm.binDir

	cmd.Env = buildServerEnv(sm.binDir)

	stdoutPipe, err := cmd.StdoutPipe()
	if err != nil {
		return nil, "", err
	}
	stderrPipe, err := cmd.StderrPipe()
	if err != nil {
		return nil, "", err
	}

	if err := cmd.Start(); err != nil {
		return nil, "", fmt.Errorf("failed to start llama-server: %w", err)
	}

	// Register with OS kernel job object / process tree tracking so child is terminated when app closes
	assignProcessToJob(cmd.Process)

	sm.cmd = cmd
	sm.running = true
	sm.startTime = time.Now()



	// Read logs from stdout and stderr
	go sm.streamLogs(stdoutPipe)
	go sm.streamLogs(stderrPipe)

	exitChan := make(chan error, 1)

	// Wait in background to track exit
	go func() {
		waitErr := cmd.Wait()
		sm.mu.Lock()
		sm.running = false
		if waitErr != nil {
			errReason := sm.getLastMeaningfulErrorLocked()
			if errReason != "" {
				sm.lastError = fmt.Sprintf("Process exited: %v (%s)", waitErr, errReason)
			} else {
				sm.lastError = fmt.Sprintf("Process exited: %v", waitErr)
			}
			sm.addLogLocked(fmt.Sprintf("[System] llama-server process (PID %d) exited: %v", cmd.Process.Pid, waitErr))
		} else {
			sm.lastError = ""
			sm.addLogLocked(fmt.Sprintf("[System] llama-server process (PID %d) stopped cleanly", cmd.Process.Pid))
		}

		cb := sm.statusCallback
		st := sm.getStatusLocked()
		sm.mu.Unlock()

		select {
		case exitChan <- waitErr:
		default:
		}

		if cb != nil {
			cb(st)
		}
	}()

	sm.addLogLocked(fmt.Sprintf("[System] Started llama-server with model %s on %s:%d", filepath.Base(cfg.ModelPath), cfg.Host, cfg.Port))

	targetHost := cfg.Host
	if targetHost == "" || targetHost == "0.0.0.0" {
		targetHost = "127.0.0.1"
	}
	healthURL := fmt.Sprintf("http://%s:%d/health", targetHost, cfg.Port)
	return exitChan, healthURL, nil
}

func (sm *ServerManager) Stop() error {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	if !sm.running || sm.cmd == nil || sm.cmd.Process == nil {
		_ = KillZombieProcesses()
		time.Sleep(100 * time.Millisecond)
		return nil
	}

	pid := sm.cmd.Process.Pid
	terminateProcessTree(pid)

	sm.running = false
	sm.lastError = ""
	sm.addLogLocked(fmt.Sprintf("[System] Sent stop signal to llama-server (PID %d)", pid))

	// Clean up any lingering zombie child processes
	_ = KillZombieProcesses()

	// Release unused memory pages and process working set back to OS
	trimProcessWorkingSet()
	debug.FreeOSMemory()

	// Wait briefly for OS to flush and release process file locks
	time.Sleep(200 * time.Millisecond)

	cb := sm.statusCallback
	st := sm.getStatusLocked()
	if cb != nil {
		go cb(st)
	}

	return nil
}

func (sm *ServerManager) getStatusLocked() ServerStatus {
	hasVision := strings.TrimSpace(sm.cfg.MMProjPath) != ""
	if hasVision {
		if _, err := os.Stat(sm.cfg.MMProjPath); err != nil {
			hasVision = false
		}
	}

	activeLoraCount := 0
	for _, la := range sm.cfg.LoraAdapters {
		if la.Enabled && strings.TrimSpace(la.Path) != "" {
			activeLoraCount++
		}
	}

	execMode := sm.cfg.ExecutionMode
	if execMode == "" {
		if sm.cfg.GPULayers == 0 {
			execMode = "cpu"
		} else {
			execMode = "gpu"
		}
	}

	status := ServerStatus{
		Running:       sm.running,
		Host:          sm.cfg.Host,
		Port:          sm.cfg.Port,
		ActiveModel:   filepath.Base(sm.cfg.ModelPath),
		ErrorMsg:      sm.lastError,
		HasVision:     hasVision,
		MMProjPath:    sm.cfg.MMProjPath,
		LoraCount:     activeLoraCount,
		ExecutionMode: execMode,
		GPULayers:     sm.cfg.GPULayers,
	}

	if sm.running && sm.cmd != nil && sm.cmd.Process != nil {
		status.PID = sm.cmd.Process.Pid
		status.UptimeSeconds = int64(time.Since(sm.startTime).Seconds())
	}

	return status
}

func (sm *ServerManager) getLastMeaningfulErrorLocked() string {
	if len(sm.logBuffer) == 0 {
		return ""
	}
	// Search backwards for the most informative error line
	for i := len(sm.logBuffer) - 1; i >= 0; i-- {
		line := strings.TrimSpace(sm.logBuffer[i])
		if line == "" || strings.HasPrefix(line, "[System]") {
			continue
		}
		lower := strings.ToLower(line)
		if strings.Contains(lower, "error") ||
			strings.Contains(lower, "failed") ||
			strings.Contains(lower, "cudamalloc") ||
			strings.Contains(lower, "out of memory") ||
			strings.Contains(lower, "cannot open") ||
			strings.Contains(lower, "exception") ||
			strings.Contains(lower, "invalid") ||
			strings.Contains(lower, "dyld") ||
			strings.Contains(lower, "library not loaded") ||
			strings.Contains(lower, "shared libraries") ||
			strings.Contains(lower, "permission denied") ||
			strings.Contains(lower, "segmentation fault") ||
			strings.Contains(lower, "illegal instruction") ||
			strings.Contains(lower, "abort") ||
			strings.Contains(lower, "killed") {
			if len(line) > 160 {
				line = line[:157] + "..."
			}
			return line
		}
	}

	// Fallback to the last non-system log line
	for i := len(sm.logBuffer) - 1; i >= 0; i-- {
		line := strings.TrimSpace(sm.logBuffer[i])
		if line != "" && !strings.HasPrefix(line, "[System]") {
			if len(line) > 160 {
				line = line[:157] + "..."
			}
			return line
		}
	}
	return ""
}

func (sm *ServerManager) getLastErrorSnippetLocked() string {
	if len(sm.logBuffer) == 0 {
		return ""
	}
	start := 0
	if len(sm.logBuffer) > 4 {
		start = len(sm.logBuffer) - 4
	}
	return strings.Join(sm.logBuffer[start:], " | ")
}

func (sm *ServerManager) GetStatus() ServerStatus {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	status := sm.getStatusLocked()
	if sm.running && sm.cmd != nil && sm.cmd.Process != nil {
		go sm.queryServerMetrics()
	}

	return status
}

func (sm *ServerManager) queryServerMetrics() {
	targetHost := sm.cfg.Host
	if targetHost == "" || targetHost == "0.0.0.0" {
		targetHost = "127.0.0.1"
	}
	url := fmt.Sprintf("http://%s:%d/health", targetHost, sm.cfg.Port)
	client := http.Client{Timeout: 500 * time.Millisecond}
	resp, err := client.Get(url)
	if err == nil {
		resp.Body.Close()
	}
}

func (sm *ServerManager) GetRecentLogs() []string {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	res := make([]string, len(sm.logBuffer))
	copy(res, sm.logBuffer)
	return res
}

func (sm *ServerManager) streamLogs(reader io.Reader) {
	scanner := bufio.NewScanner(reader)
	buf := make([]byte, 64*1024)
	scanner.Buffer(buf, 1024*1024)
	for scanner.Scan() {
		line := scanner.Text()
		sm.addLog(line)
	}
	if err := scanner.Err(); err != nil && err != io.EOF {
		sm.addLog(fmt.Sprintf("[System] Log scanner notice: %v", err))
	}
}

func (sm *ServerManager) addLogLocked(line string) {
	if len(sm.logBuffer) >= sm.maxLogs {
		trimmed := make([]string, sm.maxLogs-1, sm.maxLogs)
		copy(trimmed, sm.logBuffer[len(sm.logBuffer)-(sm.maxLogs-1):])
		sm.logBuffer = trimmed
	}
	sm.logBuffer = append(sm.logBuffer, line)
	cb := sm.logCallback
	if cb != nil {
		go cb(line)
	}
}

func (sm *ServerManager) addLog(line string) {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	sm.addLogLocked(line)
}

// ChatMessage represents a message in OpenAI compatible chat format.
type ChatMessage struct {
	Role    string      `json:"role"`
	Content interface{} `json:"content"`
}

// SendChatMessage proxies chat request to running llama-server with an optional reasoning effort.
func (sm *ServerManager) SendChatMessage(messages []ChatMessage, temperature float64, reasoningEffort string) (string, error) {
	return sm.SendChatMessageWithModel("", messages, temperature, reasoningEffort)
}

// SendChatMessageWithModel proxies chat request to running llama-server with an optional model name and reasoning effort.
func (sm *ServerManager) SendChatMessageWithModel(model string, messages []ChatMessage, temperature float64, reasoningEffort string) (string, error) {
	sm.mu.Lock()
	host := sm.cfg.Host
	port := sm.cfg.Port
	running := sm.running
	defaultEffort := sm.cfg.ReasoningEffort
	maxPredict := sm.cfg.MaxPredict
	preserveThinking := sm.cfg.PreserveThinking
	sm.mu.Unlock()

	if !running {
		return "", fmt.Errorf("server is not running")
	}

	reqBody := map[string]interface{}{
		"messages":    messages,
		"temperature": temperature,
		"stream":      false,
	}
	if model != "" {
		reqBody["model"] = model
	}
	if maxPredict > 0 {
		reqBody["max_tokens"] = maxPredict
	}

	effort := strings.TrimSpace(reasoningEffort)
	if effort == "" {
		effort = strings.TrimSpace(defaultEffort)
	}

	kwargs := map[string]interface{}{}
	if effort != "" && effort != "default" && effort != "auto" {
		if effort == "off" || effort == "none" {
			kwargs["enable_thinking"] = false
		} else {
			reqBody["reasoning_effort"] = effort
			kwargs["reasoning_effort"] = effort
		}
	}
	if preserveThinking {
		kwargs["preserve_thinking"] = true
	}
	if len(kwargs) > 0 {
		reqBody["chat_template_kwargs"] = kwargs
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return "", err
	}

	targetHost := host
	if targetHost == "" || targetHost == "0.0.0.0" {
		targetHost = "127.0.0.1"
	}
	url := fmt.Sprintf("http://%s:%d/v1/chat/completions", targetHost, port)
	client := http.Client{Timeout: 180 * time.Second}
	resp, err := client.Post(url, "application/json", strings.NewReader(string(jsonData)))
	if err != nil {
		return "", fmt.Errorf("failed to call llama-server: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		if len(messages) > 0 && messages[len(messages)-1].Role == "assistant" {
			_ = resp.Body.Close()
			lastAssist := messages[len(messages)-1]
			fallbackMessages := append([]ChatMessage(nil), messages[:len(messages)-1]...)
			fallbackMessages = append(fallbackMessages, ChatMessage{
				Role:    "user",
				Content: fmt.Sprintf("Continue from where you left off without repeating:\n\n%v", lastAssist.Content),
			})
			reqBody["messages"] = fallbackMessages
			if fbJSON, fbErr := json.Marshal(reqBody); fbErr == nil {
				if fbResp, fbDoErr := client.Post(url, "application/json", strings.NewReader(string(fbJSON))); fbDoErr == nil && fbResp.StatusCode == http.StatusOK {
					resp = fbResp
				}
			}
		}
	}

	if resp.StatusCode != http.StatusOK {
		b, _ := io.ReadAll(resp.Body)
		if resp.StatusCode == http.StatusServiceUnavailable {
			return "", fmt.Errorf("model is still loading (HTTP 503). Please wait a few seconds and try again")
		}
		return "", fmt.Errorf("llama-server returned HTTP %d: %s", resp.StatusCode, string(b))
	}

	var chatResp struct {
		Choices []struct {
			Message struct {
				Content          string `json:"content"`
				ReasoningContent string `json:"reasoning_content"`
				Reasoning        string `json:"reasoning"`
			} `json:"message"`
		} `json:"choices"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&chatResp); err != nil {
		return "", err
	}

	if len(chatResp.Choices) > 0 {
		msg := chatResp.Choices[0].Message
		res := msg.Content
		reasoning := strings.TrimSpace(msg.ReasoningContent)
		if reasoning == "" {
			reasoning = strings.TrimSpace(msg.Reasoning)
		}

		if reasoning != "" {
			if !strings.Contains(res, "<think>") && !strings.Contains(res, "<thought>") {
				if res == "" {
					res = fmt.Sprintf("<think>\n%s\n</think>", reasoning)
				} else {
					res = fmt.Sprintf("<think>\n%s\n</think>\n%s", reasoning, res)
				}
			}
		}
		return res, nil
	}

	return "", fmt.Errorf("no response choices returned")
}

// StopChatStream cancels an ongoing streaming chat request for the given session.
func (sm *ServerManager) StopChatStream(sessionID string) error {
	sm.streamMu.Lock()
	defer sm.streamMu.Unlock()
	if cancel, exists := sm.streamCancels[sessionID]; exists {
		cancel()
		delete(sm.streamCancels, sessionID)
	}
	return nil
}

// StreamChatMessage proxies streaming chat completions directly from llama-server via Go
// to completely bypass browser CORS and WebKitGTK mixed-content restrictions across Linux and macOS.
func (sm *ServerManager) StreamChatMessage(win *mygo.Window, sessionID string, nodeID string, model string, messages []ChatMessage, temperature float64, reasoningEffort string) error {
	emitChunk := func(c ChatStreamChunk) {
		if win != nil {
			_ = ChatChunkEvent.Emit(win, c)
		} else {
			_ = ChatChunkEvent.Broadcast(c)
		}
	}

	sm.mu.Lock()
	host := sm.cfg.Host
	port := sm.cfg.Port
	running := sm.running
	defaultEffort := sm.cfg.ReasoningEffort
	maxPredict := sm.cfg.MaxPredict
	preserveThinking := sm.cfg.PreserveThinking
	sm.mu.Unlock()

	if !running {
		err := fmt.Errorf("server is not running. Please start the server on the Overview tab first")
		emitChunk(ChatStreamChunk{
			SessionID: sessionID,
			NodeID:    nodeID,
			Error:     err.Error(),
			Done:      true,
		})
		return err
	}

	targetHost := host
	if targetHost == "" || targetHost == "0.0.0.0" {
		targetHost = "127.0.0.1"
	}

	reqBody := map[string]interface{}{
		"messages":    messages,
		"temperature": temperature,
		"stream":      true,
	}
	if model != "" {
		reqBody["model"] = model
	}
	if maxPredict > 0 {
		reqBody["max_tokens"] = maxPredict
	}

	effort := strings.TrimSpace(reasoningEffort)
	if effort == "" {
		effort = strings.TrimSpace(defaultEffort)
	}

	kwargs := map[string]interface{}{}
	if effort != "" && effort != "default" && effort != "auto" {
		if effort == "off" || effort == "none" {
			kwargs["enable_thinking"] = false
		} else {
			reqBody["reasoning_effort"] = effort
			kwargs["reasoning_effort"] = effort
		}
	}
	if preserveThinking {
		kwargs["preserve_thinking"] = true
	}
	if len(kwargs) > 0 {
		reqBody["chat_template_kwargs"] = kwargs
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		emitChunk(ChatStreamChunk{
			SessionID: sessionID,
			NodeID:    nodeID,
			Error:     err.Error(),
			Done:      true,
		})
		return err
	}

	ctx, cancel := context.WithCancel(context.Background())
	sm.streamMu.Lock()
	if sm.streamCancels == nil {
		sm.streamCancels = make(map[string]context.CancelFunc)
	}
	if oldCancel, exists := sm.streamCancels[sessionID]; exists {
		oldCancel()
	}
	sm.streamCancels[sessionID] = cancel
	sm.streamMu.Unlock()

	defer func() {
		sm.streamMu.Lock()
		delete(sm.streamCancels, sessionID)
		sm.streamMu.Unlock()
		cancel()
	}()

	// Streaming client without total body timeout so unlimited/long generations never abort mid-stream
	client := http.Client{
		Transport: &http.Transport{
			ResponseHeaderTimeout: 120 * time.Second,
		},
	}

	// True continuation via /apply-template + /completion when trailing message is assistant prefill
	if len(messages) > 0 && messages[len(messages)-1].Role == "assistant" {
		handled, contErr := sm.tryStreamContinuation(ctx, &client, targetHost, port, sessionID, nodeID, messages, temperature, maxPredict, emitChunk)
		if handled {
			return contErr
		}
	}

	url := fmt.Sprintf("http://%s:%d/v1/chat/completions", targetHost, port)
	req, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(jsonData))
	if err != nil {
		emitChunk(ChatStreamChunk{
			SessionID: sessionID,
			NodeID:    nodeID,
			Error:     err.Error(),
			Done:      true,
		})
		return err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := client.Do(req)
	if err != nil {
		if errors.Is(ctx.Err(), context.Canceled) {
			return nil
		}
		emitChunk(ChatStreamChunk{
			SessionID: sessionID,
			NodeID:    nodeID,
			Error:     fmt.Sprintf("Failed to call llama-server: %v", err),
			Done:      true,
		})
		return fmt.Errorf("failed to call llama-server: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		// If the server rejected trailing assistant prefill (e.g. strict template or bad request),
		// gracefully fall back to requesting continuation as a user message.
		if len(messages) > 0 && messages[len(messages)-1].Role == "assistant" {
			_ = resp.Body.Close()
			lastAssist := messages[len(messages)-1]
			fallbackMessages := append([]ChatMessage(nil), messages[:len(messages)-1]...)
			fallbackMessages = append(fallbackMessages, ChatMessage{
				Role:    "user",
				Content: fmt.Sprintf("Continue from where you left off without repeating:\n\n%v", lastAssist.Content),
			})
			reqBody["messages"] = fallbackMessages
			if fbJSON, fbErr := json.Marshal(reqBody); fbErr == nil {
				if fbReq, fbReqErr := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(fbJSON)); fbReqErr == nil {
					fbReq.Header.Set("Content-Type", "application/json")
					if fbResp, fbDoErr := client.Do(fbReq); fbDoErr == nil && fbResp.StatusCode == http.StatusOK {
						resp = fbResp
					}
				}
			}
		}
	}

	if resp.StatusCode != http.StatusOK {
		b, _ := io.ReadAll(resp.Body)
		errText := string(b)
		if resp.StatusCode == http.StatusServiceUnavailable {
			errText = "model is still loading (HTTP 503). Please wait a few seconds and try again"
		} else if strings.TrimSpace(errText) == "" {
			errText = fmt.Sprintf("llama-server returned HTTP %d", resp.StatusCode)
		}
		emitChunk(ChatStreamChunk{
			SessionID: sessionID,
			NodeID:    nodeID,
			Error:     errText,
			Done:      true,
		})
		return fmt.Errorf("%s", errText)
	}

	reader := bufio.NewReader(resp.Body)
	totalTokens := 0
	finishReason := ""
	for {
		line, err := reader.ReadString('\n')
		if err != nil {
			if errors.Is(ctx.Err(), context.Canceled) || errors.Is(err, io.EOF) {
				break
			}
			sm.mu.Lock(); sm.addLogLocked(fmt.Sprintf("[StreamChat] Stream read interrupted after %d tokens: %v", totalTokens, err)); sm.mu.Unlock()
			emitChunk(ChatStreamChunk{
				SessionID: sessionID,
				NodeID:    nodeID,
				Error:     fmt.Sprintf("Stream interrupted after %d tokens: %v", totalTokens, err),
				Done:      true,
			})
			return err
		}
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, ":") {
			continue
		}
		if trimmed == "data: [DONE]" {
			break
		}
		if strings.HasPrefix(trimmed, "data:") {
			dataJSON := strings.TrimSpace(strings.TrimPrefix(trimmed, "data:"))
			if dataJSON == "[DONE]" {
				break
			}

			// Handle potential server-side error payload
			var errPayload struct {
				Error struct {
					Message string `json:"message"`
					Code    int    `json:"code"`
				} `json:"error"`
			}
			if err := json.Unmarshal([]byte(dataJSON), &errPayload); err == nil && errPayload.Error.Message != "" {
				emitChunk(ChatStreamChunk{
					SessionID: sessionID,
					NodeID:    nodeID,
					Error:     errPayload.Error.Message,
					Done:      true,
				})
				return fmt.Errorf("llama-server stream error: %s", errPayload.Error.Message)
			}

			var chunk struct {
				Choices []struct {
					Delta struct {
						Content          string `json:"content"`
						ReasoningContent string `json:"reasoning_content"`
						Reasoning        string `json:"reasoning"`
						Text             string `json:"text"`
					} `json:"delta"`
					Text    string `json:"text"`
					Message struct {
						Content          string `json:"content"`
						ReasoningContent string `json:"reasoning_content"`
					} `json:"message"`
					FinishReason string `json:"finish_reason"`
				} `json:"choices"`
			}
			if err := json.Unmarshal([]byte(dataJSON), &chunk); err == nil {
				if len(chunk.Choices) > 0 {
					choice := chunk.Choices[0]
					if choice.FinishReason != "" {
						finishReason = choice.FinishReason
					}
					content := choice.Delta.Content
					if content == "" {
						content = choice.Delta.Text
					}
					if content == "" {
						content = choice.Text
					}
					if content == "" {
						content = choice.Message.Content
					}

					reasoning := choice.Delta.ReasoningContent
					if reasoning == "" {
						reasoning = choice.Delta.Reasoning
					}
					if reasoning == "" {
						reasoning = choice.Message.ReasoningContent
					}

					if content != "" || reasoning != "" {
						totalTokens++
						emitChunk(ChatStreamChunk{
							SessionID: sessionID,
							NodeID:    nodeID,
							Content:   content,
							Reasoning: reasoning,
						})
					}
				}
			}
		}
	}

	// Automatic Fallback: if streaming completed with 0 tokens and was not explicitly cancelled,
	// fall back directly to non-streaming RPC completion to guarantee generation!
	if totalTokens == 0 && !errors.Is(ctx.Err(), context.Canceled) {
		reply, rpcErr := sm.SendChatMessageWithModel(model, messages, temperature, reasoningEffort)
		if rpcErr != nil {
			emitChunk(ChatStreamChunk{
				SessionID: sessionID,
				NodeID:    nodeID,
				Error:     fmt.Sprintf("Failed to generate response: %v", rpcErr),
				Done:      true,
			})
			return rpcErr
		}
		emitChunk(ChatStreamChunk{
			SessionID: sessionID,
			NodeID:    nodeID,
			Content:   reply,
			Done:      true,
		})
		return nil
	}

	emitChunk(ChatStreamChunk{
		SessionID:    sessionID,
		NodeID:       nodeID,
		Done:         true,
		FinishReason: finishReason,
	})

	return nil
}

// tryStreamContinuation uses llama-server /apply-template + /completion to continue
// an assistant response from the exact last character without adding closing turn tokens.
func (sm *ServerManager) tryStreamContinuation(
	ctx context.Context,
	client *http.Client,
	host string,
	port int,
	sessionID string,
	nodeID string,
	messages []ChatMessage,
	temperature float64,
	maxPredict int,
	emitChunk func(ChatStreamChunk),
) (bool, error) {
	if len(messages) == 0 {
		return false, nil
	}
	priorMessages := messages[:len(messages)-1]
	prefillText := fmt.Sprintf("%v", messages[len(messages)-1].Content)

	tmplReqBody := map[string]interface{}{
		"messages": priorMessages,
	}
	tmplJSON, err := json.Marshal(tmplReqBody)
	if err != nil {
		return false, nil
	}

	tmplURL := fmt.Sprintf("http://%s:%d/apply-template", host, port)
	tmplReq, err := http.NewRequestWithContext(ctx, "POST", tmplURL, bytes.NewReader(tmplJSON))
	if err != nil {
		return false, nil
	}
	tmplReq.Header.Set("Content-Type", "application/json")

	tmplResp, err := client.Do(tmplReq)
	if err != nil {
		return false, nil
	}
	defer tmplResp.Body.Close()

	if tmplResp.StatusCode != http.StatusOK {
		return false, nil
	}

	var tmplResult struct {
		Prompt string `json:"prompt"`
	}
	if err := json.NewDecoder(tmplResp.Body).Decode(&tmplResult); err != nil || tmplResult.Prompt == "" {
		return false, nil
	}

	fullPrompt := tmplResult.Prompt + prefillText
	nPredict := -1
	if maxPredict > 0 {
		nPredict = maxPredict
	}

	compReqBody := map[string]interface{}{
		"prompt":       fullPrompt,
		"stream":       true,
		"temperature":  temperature,
		"n_predict":    nPredict,
		"cache_prompt": true,
	}
	compJSON, err := json.Marshal(compReqBody)
	if err != nil {
		return false, nil
	}

	compURL := fmt.Sprintf("http://%s:%d/completion", host, port)
	compReq, err := http.NewRequestWithContext(ctx, "POST", compURL, bytes.NewReader(compJSON))
	if err != nil {
		return false, nil
	}
	compReq.Header.Set("Content-Type", "application/json")

	compResp, err := client.Do(compReq)
	if err != nil {
		if errors.Is(ctx.Err(), context.Canceled) {
			return true, nil
		}
		return false, nil
	}
	defer compResp.Body.Close()

	if compResp.StatusCode != http.StatusOK {
		return false, nil
	}

	reader := bufio.NewReader(compResp.Body)
	contFinishReason := ""
	for {
		line, readErr := reader.ReadString('\n')
		if readErr != nil {
			break
		}
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, ":") {
			continue
		}
		if trimmed == "data: [DONE]" {
			break
		}
		if strings.HasPrefix(trimmed, "data:") {
			dataJSON := strings.TrimSpace(strings.TrimPrefix(trimmed, "data:"))
			if dataJSON == "[DONE]" {
				break
			}
			var compChunk struct {
				Content  string `json:"content"`
				Stop     bool   `json:"stop"`
				StopType string `json:"stop_type"`
			}
			if err := json.Unmarshal([]byte(dataJSON), &compChunk); err == nil {
				if compChunk.Content != "" {
					emitChunk(ChatStreamChunk{
						SessionID: sessionID,
						NodeID:    nodeID,
						Content:   compChunk.Content,
					})
				}
				if compChunk.Stop {
					if compChunk.StopType == "limit" {
						contFinishReason = "length"
					} else {
						contFinishReason = "stop"
					}
					break
				}
			}
		}
	}

	emitChunk(ChatStreamChunk{
		SessionID:    sessionID,
		NodeID:       nodeID,
		Done:         true,
		FinishReason: contFinishReason,
	})
	return true, nil
}

// GetRuntimeLoraAdapters queries llama-server GET /lora-adapters
func (sm *ServerManager) GetRuntimeLoraAdapters() ([]RuntimeLoraInfo, error) {
	sm.mu.Lock()
	host := sm.cfg.Host
	port := sm.cfg.Port
	running := sm.running
	sm.mu.Unlock()

	if !running {
		return nil, fmt.Errorf("server is not running")
	}

	targetHost := host
	if targetHost == "" || targetHost == "0.0.0.0" {
		targetHost = "127.0.0.1"
	}
	url := fmt.Sprintf("http://%s:%d/lora-adapters", targetHost, port)
	client := http.Client{Timeout: 5 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return nil, fmt.Errorf("failed to get lora adapters: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		b, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("llama-server returned HTTP %d: %s", resp.StatusCode, string(b))
	}

	var adapters []RuntimeLoraInfo
	if err := json.NewDecoder(resp.Body).Decode(&adapters); err != nil {
		return nil, fmt.Errorf("failed to decode lora adapters: %w", err)
	}
	return adapters, nil
}

// SetRuntimeLoraAdapters sends POST /lora-adapters to dynamically update scales without server restart
func (sm *ServerManager) SetRuntimeLoraAdapters(adapters []RuntimeLoraInfo) error {
	sm.mu.Lock()
	host := sm.cfg.Host
	port := sm.cfg.Port
	running := sm.running
	sm.mu.Unlock()

	if !running {
		return fmt.Errorf("server is not running")
	}

	targetHost := host
	if targetHost == "" || targetHost == "0.0.0.0" {
		targetHost = "127.0.0.1"
	}
	url := fmt.Sprintf("http://%s:%d/lora-adapters", targetHost, port)

	payload, err := json.Marshal(adapters)
	if err != nil {
		return fmt.Errorf("failed to encode lora update: %w", err)
	}

	client := http.Client{Timeout: 5 * time.Second}
	resp, err := client.Post(url, "application/json", bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("failed to post lora adapters: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("llama-server returned HTTP %d: %s", resp.StatusCode, string(b))
	}

	return nil
}

func (sm *ServerManager) syncStartupLoraScales(cfg ServerConfig) {
	if len(cfg.LoraAdapters) == 0 {
		return
	}
	runtimeAdapters, err := sm.GetRuntimeLoraAdapters()
	if err != nil || len(runtimeAdapters) == 0 {
		return
	}

	var updates []RuntimeLoraInfo
	idx := 0
	for _, la := range cfg.LoraAdapters {
		if !la.Enabled || strings.TrimSpace(la.Path) == "" {
			continue
		}
		if idx < len(runtimeAdapters) {
			scale := la.Scale
			if scale <= 0 {
				scale = 1.0
			}
			updates = append(updates, RuntimeLoraInfo{
				ID:    runtimeAdapters[idx].ID,
				Scale: scale,
			})
			idx++
		}
	}
	if len(updates) > 0 {
		_ = sm.SetRuntimeLoraAdapters(updates)
	}
}
