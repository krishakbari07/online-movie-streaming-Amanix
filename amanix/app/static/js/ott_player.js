/**
 * Premium OTT Video Player Overlay Controller
 * Integrates on top of the browser's default media player controls.
 * Handles timeline cutting (trimmer), MediaRecorder downloads, double-click seeks,
 * skip intro/recap prompts, next episode prompts, and keyboard hotkeys.
 */
class OTTPlayer {
    constructor(wrapperSelector, videoSelector, options = {}) {
        this.wrapper = document.querySelector(wrapperSelector);
        this.video = document.querySelector(videoSelector);
        if (!this.wrapper || !this.video) {
            console.error("OTTPlayer: Wrapper or Video element not found!");
            return;
        }

        this.title = options.title || "Amanix Feature";
        this.nextEpisodeUrl = options.nextEpisodeUrl || null;
        this.isEpisode = options.isEpisode || false;
        
        // Trimmer states
        this.isTrimmerOpen = false;
        this.isPreviewLooping = false;
        this.clipStart = 0;
        this.clipEnd = 0;
        
        // Recording states
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.isRecording = false;

        // URL Parameter Clip States
        this.isUrlClipMode = false;
        this.urlStart = null;
        this.urlEnd = null;

        this.init();
    }

    init() {
        this.queryElements();
        this.parseUrlParameters();
        this.bindEvents();
        this.setupKeyboardShortcuts();
        this.setupTrimmer();
        this.setupInactivityTimer();
        
        // Initial setup of duration
        if (this.video.readyState >= 1) {
            this.updateDurationDisplay();
        }
    }

    queryElements() {
        // Floating button & Panel
        this.trimmerBtn = this.wrapper.querySelector("#trimmerBtn");
        this.clipPanel = this.wrapper.querySelector("#clipPanel");
        this.clipCloseBtn = this.wrapper.querySelector("#clipCloseBtn");
        
        // Slider Handles
        this.sliderStart = this.wrapper.querySelector("#trimmerStartRange");
        this.sliderEnd = this.wrapper.querySelector("#trimmerEndRange");
        this.selectedTrack = this.wrapper.querySelector("#trimmerSelectedTrack");
        this.inputStart = this.wrapper.querySelector("#trimmerStartTimeInput");
        this.inputEnd = this.wrapper.querySelector("#trimmerEndRange"); // Fallback check
        this.inputStartText = this.wrapper.querySelector("#trimmerStartTimeInput");
        this.inputEndText = this.wrapper.querySelector("#trimmerEndTimeInput");
        
        // Action Buttons
        this.btnPreviewClip = this.wrapper.querySelector("#btnPreviewClip");
        this.btnExportClip = this.wrapper.querySelector("#btnExportClip");
        this.btnShareClip = this.wrapper.querySelector("#btnShareClip");
        
        // Recording Indicators
        this.recordOverlay = this.wrapper.querySelector("#trimmerRecordOverlay");
        this.recordStatus = this.wrapper.querySelector("#trimmerRecordStatus");
        this.cancelRecordBtn = this.wrapper.querySelector("#cancelRecordBtn");
        
        // Double tap overlays
        this.tapIndicatorLeft = this.wrapper.querySelector("#tapIndicatorLeft");
        this.tapIndicatorRight = this.wrapper.querySelector("#tapIndicatorRight");
        this.playOverlay = this.wrapper.querySelector("#playOverlay");
        
        // Skip prompts
        this.skipIntroBtn = this.wrapper.querySelector("#skipIntroBtn");
        this.nextEpisodeBtn = this.wrapper.querySelector("#nextEpisodeOverlay");
        this.clipBanner = this.wrapper.querySelector("#clipBanner");
        
        // Volume toast
        this.volumeToast = this.wrapper.querySelector("#volumeToast");
        this.volumeToastFill = this.wrapper.querySelector("#volumeToastFill");
    }

    parseUrlParameters() {
        const urlParams = new URLSearchParams(window.location.search);
        const start = urlParams.get("start");
        const end = urlParams.get("end");
        
        if (start !== null && end !== null) {
            this.isUrlClipMode = true;
            this.urlStart = parseFloat(start);
            this.urlEnd = parseFloat(end);
            
            // Set initial start time
            this.video.currentTime = this.urlStart;
            
            // Display banner
            if (this.clipBanner) {
                this.clipBanner.classList.add("show");
                const fullVideoLink = this.clipBanner.querySelector("a");
                if (fullVideoLink) {
                    fullVideoLink.href = window.location.pathname;
                }
            }
        }
    }

    bindEvents() {
        // Play / Pause event bindings
        this.video.addEventListener("play", () => this.onPlayStateChange(true));
        this.video.addEventListener("pause", () => this.onPlayStateChange(false));
        
        // Time & Metadata updates
        this.video.addEventListener("timeupdate", () => this.onTimeUpdate());
        this.video.addEventListener("loadedmetadata", () => this.updateDurationDisplay());

        // Double tap / Double click seek on video screen
        let lastTap = 0;
        this.wrapper.addEventListener("click", (e) => {
            // Ignore clicks on controls/panels/buttons
            if (e.target.closest(".clip-panel") || e.target.closest(".floating-trim-btn") || e.target.closest(".skip-intro-btn") || e.target.closest(".next-episode-overlay") || e.target.closest(".clip-banner")) {
                return;
            }
            
            // Let normal controls handle clicking if the click is on the lower portion of the video element (native controls area)
            const rect = this.wrapper.getBoundingClientRect();
            const clickY = e.clientY - rect.top;
            if (clickY > rect.height - 50) {
                return; // User clicked near bottom controls, let native behavior run
            }

            const currentTime = new Date().getTime();
            const tapLength = currentTime - lastTap;
            
            if (tapLength < 300 && tapLength > 0) {
                e.preventDefault();
                const clickX = e.clientX - rect.left;
                
                if (clickX < rect.width / 2) {
                    this.skipVideo(-10);
                    this.triggerTapIndicator("left");
                } else {
                    this.skipVideo(10);
                    this.triggerTapIndicator("right");
                }
            }
            lastTap = currentTime;
        });

        // Skip Intro Button Trigger
        if (this.skipIntroBtn) {
            this.skipIntroBtn.addEventListener("click", () => {
                this.video.currentTime = 90;
                this.skipIntroBtn.classList.remove("show");
                this.showToast("Skipped Opening Credits");
            });
        }

        // Next Episode Button Trigger
        if (this.nextEpisodeBtn && this.nextEpisodeUrl) {
            this.nextEpisodeBtn.addEventListener("click", () => {
                window.location.href = this.nextEpisodeUrl;
            });
        }
    }

    onPlayStateChange(isPlaying) {
        if (isPlaying) {
            this.wrapper.classList.remove("paused");
        } else {
            this.wrapper.classList.add("paused");
        }
    }

    onTimeUpdate() {
        const time = this.video.currentTime;
        const duration = this.video.duration || 0;

        // Loop / limit check for URL parameter clip mode
        if (this.isUrlClipMode && this.urlEnd !== null) {
            if (time >= this.urlEnd || time < this.urlStart) {
                this.video.currentTime = this.urlStart;
                if (this.video.paused) {
                    this.video.play().catch(e => console.log(e));
                }
                this.showToast("Looping clip section");
            }
        }

        // Loop / limit check for Trimmer preview mode
        if (this.isPreviewLooping) {
            if (time >= this.clipEnd || time < this.clipStart) {
                this.video.currentTime = this.clipStart;
                if (this.video.paused) {
                    this.video.play().catch(e => console.log(e));
                }
            }
        }

        // Show/hide Skip Intro button dynamically
        if (this.skipIntroBtn) {
            if (time >= 15 && time <= 90 && !this.isUrlClipMode && !this.isTrimmerOpen) {
                this.skipIntroBtn.classList.add("show");
            } else {
                this.skipIntroBtn.classList.remove("show");
            }
        }

        // Show/hide Next Episode button dynamically
        if (this.nextEpisodeBtn && this.nextEpisodeUrl && duration > 0) {
            if (duration - time <= 40 && !this.isUrlClipMode && !this.isTrimmerOpen) {
                this.nextEpisodeBtn.classList.add("show");
            } else {
                this.nextEpisodeBtn.classList.remove("show");
            }
        }
    }

    updateDurationDisplay() {
        const duration = this.video.duration;
        if (!isNaN(duration) && duration > 0) {
            if (this.sliderStart) this.sliderStart.max = Math.floor(duration);
            if (this.sliderEnd) this.sliderEnd.max = Math.floor(duration);
            
            // Set initial trimmer handles if they haven't been touched yet
            if (this.clipEnd === 0) {
                this.clipEnd = Math.floor(duration);
                if (this.sliderEnd) this.sliderEnd.value = this.clipEnd;
                if (this.sliderStart) this.sliderStart.value = 0;
                this.updateTrimmerValues();
            }
        }
    }

    skipVideo(seconds) {
        if (isNaN(this.video.duration)) return;
        this.video.currentTime = Math.max(0, Math.min(this.video.duration, this.video.currentTime + seconds));
    }

    triggerTapIndicator(direction) {
        const indicator = direction === "left" ? this.tapIndicatorLeft : this.tapIndicatorRight;
        if (!indicator) return;
        
        indicator.classList.remove("animate");
        void indicator.offsetWidth;
        indicator.classList.add("animate");
    }

    /* Interactive Trimmer Module */
    setupTrimmer() {
        if (!this.trimmerBtn) return;

        // Toggle panel
        this.trimmerBtn.addEventListener("click", () => this.toggleTrimmerPanel());
        if (this.clipCloseBtn) {
            this.clipCloseBtn.addEventListener("click", () => this.toggleTrimmerPanel());
        }

        // Dual handle inputs
        if (this.sliderStart && this.sliderEnd) {
            const handleStartSlider = () => {
                let startVal = parseInt(this.sliderStart.value);
                let endVal = parseInt(this.sliderEnd.value);
                
                if (startVal >= endVal) {
                    startVal = endVal - 1;
                    this.sliderStart.value = startVal;
                }
                this.clipStart = startVal;
                this.updateTrimmerValues();
            };

            const handleEndSlider = () => {
                let startVal = parseInt(this.sliderStart.value);
                let endVal = parseInt(this.sliderEnd.value);
                
                if (endVal <= startVal) {
                    endVal = startVal + 1;
                    this.sliderEnd.value = endVal;
                }
                this.clipEnd = endVal;
                this.updateTrimmerValues();
            };

            this.sliderStart.addEventListener("input", handleStartSlider);
            this.sliderEnd.addEventListener("input", handleEndSlider);
        }

        // Manual text input boxes
        if (this.inputStartText) {
            this.inputStartText.addEventListener("change", () => {
                let seconds = this.parseInputToSeconds(this.inputStartText.value);
                if (!isNaN(seconds) && seconds >= 0 && seconds < this.clipEnd) {
                    this.clipStart = seconds;
                    if (this.sliderStart) this.sliderStart.value = seconds;
                    this.updateTrimmerValues();
                } else {
                    this.inputStartText.value = this.formatTime(this.clipStart);
                }
            });
        }
        if (this.inputEndText) {
            this.inputEndText.addEventListener("change", () => {
                let seconds = this.parseInputToSeconds(this.inputEndText.value);
                const duration = this.video.duration || 10000;
                if (!isNaN(seconds) && seconds > this.clipStart && seconds <= duration) {
                    this.clipEnd = seconds;
                    if (this.sliderEnd) this.sliderEnd.value = seconds;
                    this.updateTrimmerValues();
                } else {
                    this.inputEndText.value = this.formatTime(this.clipEnd);
                }
            });
        }

        // Setup Increments adjustment buttons (+/- 1s)
        this.setupFineTuningButtons();

        // Preview Trigger
        if (this.btnPreviewClip) {
            this.btnPreviewClip.addEventListener("click", () => this.togglePreviewClip());
        }

        // Export Trigger
        if (this.btnExportClip) {
            this.btnExportClip.addEventListener("click", () => this.startExportClipRecording());
        }

        // Share Link Trigger
        if (this.btnShareClip) {
            this.btnShareClip.addEventListener("click", () => this.generateShareLink());
        }

        // Cancel recording
        if (this.cancelRecordBtn) {
            this.cancelRecordBtn.addEventListener("click", () => this.cancelRecording());
        }
    }

    toggleTrimmerPanel() {
        this.isTrimmerOpen = !this.isTrimmerOpen;
        
        if (this.isTrimmerOpen) {
            this.clipPanel.classList.add("show");
            this.trimmerBtn.classList.add("active");
            
            // Adjust loop ranges
            this.updateDurationDisplay();
            this.updateTrimmerSelectedTrack();

            if (this.skipIntroBtn) this.skipIntroBtn.classList.remove("show");
            if (this.nextEpisodeBtn) this.nextEpisodeBtn.classList.remove("show");
            
            this.showToast("Trimmer dashboard opened");
        } else {
            this.clipPanel.classList.remove("show");
            this.trimmerBtn.classList.remove("active");
            
            if (this.isPreviewLooping) {
                this.togglePreviewClip();
            }
        }
    }

    setupFineTuningButtons() {
        const binds = [
            { btnId: "#startMin", input: "start", val: -1 },
            { btnId: "#startPlus", input: "start", val: 1 },
            { btnId: "#endMin", input: "end", val: -1 },
            { btnId: "#endPlus", input: "end", val: 1 }
        ];

        binds.forEach(b => {
            const btn = this.wrapper.querySelector(b.btnId);
            if (btn) {
                btn.addEventListener("click", () => {
                    if (b.input === "start") {
                        let newTime = Math.max(0, this.clipStart + b.val);
                        if (newTime < this.clipEnd) {
                            this.clipStart = newTime;
                            if (this.sliderStart) this.sliderStart.value = newTime;
                            this.updateTrimmerValues();
                        }
                    } else {
                        let newTime = Math.min(this.video.duration || 10000, this.clipEnd + b.val);
                        if (newTime > this.clipStart) {
                            this.clipEnd = newTime;
                            if (this.sliderEnd) this.sliderEnd.value = newTime;
                            this.updateTrimmerValues();
                        }
                    }
                });
            }
        });
    }

    updateTrimmerValues() {
        if (this.inputStartText) this.inputStartText.value = this.formatTime(this.clipStart);
        if (this.inputEndText) this.inputEndText.value = this.formatTime(this.clipEnd);
        
        this.updateTrimmerSelectedTrack();

        if (this.isPreviewLooping && (this.video.currentTime < this.clipStart || this.video.currentTime > this.clipEnd)) {
            this.video.currentTime = this.clipStart;
        }
    }

    updateTrimmerSelectedTrack() {
        if (!this.selectedTrack || !this.sliderStart) return;
        
        const min = parseInt(this.sliderStart.min) || 0;
        const max = parseInt(this.sliderStart.max) || 100;
        
        const leftPercent = ((this.clipStart - min) / (max - min)) * 100;
        const widthPercent = (((this.clipEnd - this.clipStart) / (max - min)) * 100);
        
        this.selectedTrack.style.left = leftPercent + "%";
        this.selectedTrack.style.width = widthPercent + "%";
    }

    togglePreviewClip() {
        this.isPreviewLooping = !this.isPreviewLooping;
        
        if (this.isPreviewLooping) {
            this.btnPreviewClip.classList.add("active");
            this.btnPreviewClip.innerHTML = '<i class="fa-solid fa-arrows-spin fa-spin"></i> Looping Preview';
            
            this.video.currentTime = this.clipStart;
            this.video.play().catch(e => console.log(e));
            this.showToast("Looping clip preview");
        } else {
            this.btnPreviewClip.classList.remove("active");
            this.btnPreviewClip.innerHTML = '<i class="fa-solid fa-circle-play"></i> Preview Clip';
            this.showToast("Resumed regular play controls");
        }
    }

    startExportClipRecording() {
        if (this.isRecording) return;
        
        this.video.pause();
        
        // Grab stream
        let stream;
        try {
            if (this.video.captureStream) {
                stream = this.video.captureStream();
            } else if (this.video.mozCaptureStream) {
                stream = this.video.mozCaptureStream();
            } else {
                throw new Error("Canvas/Video capture stream not supported by browser.");
            }
        } catch (err) {
            console.error(err);
            alert("Streaming capture is blocked by CORS or browser restrictions. File serve must have origin policies enabled: " + err.message);
            return;
        }

        const types = [
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm',
            'video/mp4'
        ];
        
        let selectedMime = '';
        for (const type of types) {
            if (MediaRecorder.isTypeSupported(type)) {
                selectedMime = type;
                break;
            }
        }

        if (!selectedMime) {
            alert("Recording codec mimetype formats not supported by this browser.");
            return;
        }

        this.recordedChunks = [];
        this.isRecording = true;
        this.recordOverlay.classList.add("show");
        
        // Move to start time
        this.video.currentTime = this.clipStart;
        
        try {
            this.mediaRecorder = new MediaRecorder(stream, { mimeType: selectedMime });
        } catch (e) {
            console.warn(e);
            this.mediaRecorder = new MediaRecorder(stream);
        }

        this.mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
                this.recordedChunks.push(e.data);
            }
        };

        this.mediaRecorder.onstop = () => {
            if (this.recordedChunks.length > 0) {
                const extension = selectedMime.includes('mp4') ? 'mp4' : 'webm';
                const blob = new Blob(this.recordedChunks, { type: selectedMime || 'video/webm' });
                const url = URL.createObjectURL(blob);
                
                const a = document.createElement("a");
                a.style.display = "none";
                a.href = url;
                const safeTitle = this.title.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
                a.download = `clip_${safeTitle}_from_${Math.floor(this.clipStart)}s_to_${Math.floor(this.clipEnd)}s.${extension}`;
                document.body.appendChild(a);
                a.click();
                
                setTimeout(() => {
                    document.body.removeChild(a);
                    window.URL.revokeObjectURL(url);
                }, 100);
                
                this.showToast("Clip downloaded!");
            } else {
                this.showToast("Render failed. Stream empty.", true);
            }
            this.resetRecordingOverlay();
        };

        this.renderingWatcher = () => {
            const current = this.video.currentTime;
            const duration = this.clipEnd - this.clipStart;
            const progress = Math.min(100, Math.round(((current - this.clipStart) / duration) * 100));
            
            if (this.recordStatus) {
                this.recordStatus.innerHTML = `Rendering Clip: <strong>${progress}%</strong> (${this.formatTime(current - this.clipStart)} / ${this.formatTime(duration)})`;
            }

            if (current >= this.clipEnd) {
                this.stopRecordingFlow();
            }
        };

        this.video.addEventListener("timeupdate", this.renderingWatcher);
        this.mediaRecorder.start();
        
        // Capture volume control adjustments
        this.preRecordVolume = this.video.volume;
        this.preRecordMuted = this.video.muted;
        this.video.volume = 0; // keeps client quiet while recording
        this.video.muted = false;
        
        this.video.play().catch(e => {
            console.error(e);
            this.cancelRecording();
        });
    }

    stopRecordingFlow() {
        if (!this.isRecording) return;
        this.video.removeEventListener("timeupdate", this.renderingWatcher);
        this.video.pause();
        
        if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
            this.mediaRecorder.stop();
        }
    }

    cancelRecording() {
        if (!this.isRecording) return;
        this.video.removeEventListener("timeupdate", this.renderingWatcher);
        this.video.pause();
        
        if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
            this.mediaRecorder.stop();
        }
        
        this.recordedChunks = [];
        this.resetRecordingOverlay();
        this.showToast("Render cancelled", true);
    }

    resetRecordingOverlay() {
        this.isRecording = false;
        this.recordOverlay.classList.remove("show");
        
        if (this.preRecordVolume !== undefined) {
            this.video.volume = this.preRecordVolume;
            this.video.muted = this.preRecordMuted;
        }
        this.video.currentTime = this.clipStart;
    }

    generateShareLink() {
        const startSecs = Math.floor(this.clipStart);
        const endSecs = Math.floor(this.clipEnd);
        
        const currentUrl = new URL(window.location.href);
        currentUrl.searchParams.set("start", startSecs);
        currentUrl.searchParams.set("end", endSecs);
        
        const shareLink = currentUrl.toString();
        
        navigator.clipboard.writeText(shareLink)
            .then(() => this.showToast("Clip Link Copied to Clipboard!"))
            .catch(err => {
                console.error(err);
                alert("Share Link: " + shareLink);
            });
    }

    parseInputToSeconds(timeStr) {
        const parts = timeStr.split(":").map(Number);
        if (parts.length === 2) {
            return parts[0] * 60 + parts[1];
        } else if (parts.length === 3) {
            return parts[0] * 3600 + parts[1] * 60 + parts[2];
        }
        return parseInt(timeStr);
    }

    formatTime(seconds) {
        if (isNaN(seconds)) return "00:00";
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        
        const pad = (num) => num < 10 ? '0' + num : num;
        
        if (h > 0) {
            return `${h}:${pad(m)}:${pad(s)}`;
        }
        return `${pad(m)}:${pad(s)}`;
    }

    /* Keyboard Shortcuts Binding */
    setupKeyboardShortcuts() {
        document.addEventListener("keydown", (e) => {
            if (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA") {
                return;
            }

            const key = e.code;
            switch (key) {
                case "Space":
                    // Let browser default handle spacebar if focused, else toggle
                    if (document.activeElement !== this.video) {
                        e.preventDefault();
                        if (this.video.paused) {
                            this.video.play().catch(e => console.log(e));
                        } else {
                            this.video.pause();
                        }
                    }
                    break;
                case "ArrowRight":
                    e.preventDefault();
                    this.skipVideo(10);
                    this.showToast("Fast Forward +10s");
                    break;
                case "ArrowLeft":
                    e.preventDefault();
                    this.skipVideo(-10);
                    this.showToast("Rewind -10s");
                    break;
                case "ArrowUp":
                    e.preventDefault();
                    this.adjustVolume(0.05);
                    break;
                case "ArrowDown":
                    e.preventDefault();
                    this.adjustVolume(-0.05);
                    break;
                case "KeyM":
                    e.preventDefault();
                    this.video.muted = !this.video.muted;
                    this.showToast(this.video.muted ? "Muted" : "Unmuted");
                    break;
                case "KeyC":
                    e.preventDefault();
                    this.toggleTrimmerPanel();
                    break;
                case "Escape":
                    if (this.isTrimmerOpen) {
                        this.toggleTrimmerPanel();
                    }
                    break;
            }
        });
    }

    adjustVolume(amount) {
        this.video.muted = false;
        const newVolume = Math.max(0, Math.min(1, this.video.volume + amount));
        this.video.volume = newVolume;
        this.showVolumeToast(Math.round(newVolume * 100));
    }

    showVolumeToast(percent) {
        if (!this.volumeToast || !this.volumeToastFill) return;
        
        this.volumeToastFill.style.width = percent + "%";
        this.volumeToast.querySelector("span").textContent = `Volume: ${percent}%`;
        
        this.volumeToast.classList.add("show");
        clearTimeout(this.volumeToastTimeout);
        this.volumeToastTimeout = setTimeout(() => {
            this.volumeToast.classList.remove("show");
        }, 1200);
    }

    showToast(message, isError = false) {
        let container = document.getElementById("player-toast-container");
        if (!container) {
            container = document.createElement("div");
            container.id = "player-toast-container";
            Object.assign(container.style, {
                position: "absolute",
                top: "24px",
                right: "24px",
                zIndex: "2000",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                pointerEvents: "none"
            });
            this.wrapper.appendChild(container);
        }

        const toast = document.createElement("div");
        Object.assign(toast.style, {
            background: isError ? "rgba(229, 9, 20, 0.95)" : "rgba(15, 17, 23, 0.95)",
            color: "#fff",
            padding: "10px 18px",
            borderRadius: "8px",
            boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
            fontWeight: "600",
            fontSize: "0.85rem",
            backdropFilter: "blur(10px)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
            transform: "translateX(120%)",
            transition: "transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            pointerEvents: "auto"
        });

        const icon = isError ? "fa-circle-xmark" : "fa-circle-info";
        toast.innerHTML = `<i class="fa-solid ${icon}" style="color: ${isError ? '#fff' : '#ffd700'}"></i> <span>${message}</span>`;
        container.appendChild(toast);

        setTimeout(() => toast.style.transform = "translateX(0)", 10);
        
        setTimeout(() => {
            toast.style.transform = "translateX(120%)";
            setTimeout(() => toast.remove(), 400);
        }, 2200);
    }

    /* Controls hide inactivity trigger */
    setupInactivityTimer() {
        let timeout;
        const hideControls = () => {
            if (!this.video.paused && !this.isTrimmerOpen) {
                this.wrapper.classList.add("controls-hidden");
            }
        };

        const resetTimer = () => {
            this.wrapper.classList.remove("controls-hidden");
            clearTimeout(timeout);
            if (!this.isTrimmerOpen) {
                timeout = setTimeout(hideControls, 2500);
            }
        };

        this.wrapper.addEventListener("mousemove", resetTimer);
        this.video.addEventListener("play", resetTimer);
        this.video.addEventListener("pause", resetTimer);
        resetTimer();
    }
}
