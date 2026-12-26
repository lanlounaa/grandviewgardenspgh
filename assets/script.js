document.addEventListener("DOMContentLoaded", () => {
    const debug = true;
    const log = (...messages) => {
        if (debug) console.log("[scroll-debug]", ...messages);
    };

    //selecting all key elements we are working with
    const container = document.querySelector(".container");
    const scroller = document.querySelector(".scroller");
    //const progressCounter = document.querySelector(".progress-counter h1");
    const progressBar = document.querySelector(".progress-bar");
    const sections = Array.from(scroller.querySelectorAll("section"));
    const skyAsset = "Background Assets/sky_Furthest_Background.png";
    const cloudAsset = "Background Assets/clouds_Background.png";

    log("initialized", {
        container: Boolean(container),
        scroller: Boolean(scroller),
        sections: sections.length,
    });

    const smoothFactor = 0.05;
    const touchSensitivity = 2.5;
    const bufferSize = 2;

    let targetScrollX = 0;
    let currentScrollX = 0;
    let isAnimating = false;
    let currentProgressScale = 0;
    let targetProgressScale = 0;
    let lastPercentage = 0;

    let isDown = false;
    let lastTouchX = 0;
    let lastTouchY = 0;
    let touchVelocity = 0;
    let lastTouchTime = 0;

    //function that calcs distance 
    const larp = (start, end, factor) =>  start + (end - start) * factor;

    const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

    const seededRandom = (seed) => {
        let value = seed;
        return () => {
            value = (value * 9301 + 49297) % 233280;
            return value / 233280;
        };
    };

    const addBackdropLayers = () => {
        if (!container.querySelector(".sky-layer")) {
            const sky = document.createElement("img");
            sky.className = "sky-layer";
            sky.src = skyAsset;
            sky.alt = "";
            sky.setAttribute("aria-hidden", "true");
            container.prepend(sky);
        }

        sections.forEach((section, sectionIndex) => {
            if (section.querySelector(".cloud-layer")) return;

            const random = seededRandom(sectionIndex + 17);
            const cloudCount = 3 + Math.floor(random() * 3);
            const clouds = document.createElement("div");
            clouds.className = "cloud-layer";
            clouds.setAttribute("aria-hidden", "true");
            const hill = section.querySelector(".hill-foreground");
            if (hill) hill.dataset.parallaxSpeed = "1";

            for (let cloudIndex = 0; cloudIndex < cloudCount; cloudIndex += 1) {
                const cloud = document.createElement("img");
                cloud.src = cloudAsset;
                cloud.alt = "";
                cloud.style.setProperty("--cloud-left", `${-10 + random() * 105}%`);
                cloud.style.setProperty("--cloud-top", `${8 + random() * 42}%`);
                cloud.style.setProperty("--cloud-width", `${clamp(18 + random() * 20, 18, 38)}%`);
                cloud.style.setProperty("--cloud-opacity", `${0.5 + random() * 0.35}`);
                cloud.dataset.parallaxSpeed = `${0.18 + random() * 0.22}`;
                clouds.appendChild(cloud);
            }

            const stage = section.querySelector(".welcome-stage, .about-stage, .content-stage");
            if (stage) {
                section.insertBefore(clouds, stage);
            } else {
                section.appendChild(clouds);
            }
        });
    };

    const updateParallaxLayers = () => {
        document.querySelectorAll("[data-parallax-speed]").forEach((layer) => {
            const section = layer.closest("section");
            if (!section) return;
            if (layer.classList.contains("hill-foreground")) {
                layer.style.transform = "none";
                return;
            }
            const speed = Number(layer.dataset.parallaxSpeed);
            const sectionLeft = section.getBoundingClientRect().left;
            const offset = -(1 - speed) * sectionLeft;
            layer.style.transform = `translate3d(${offset}px, 0, 0)`;
        });
    };

    // Maps a section's distance from the viewport center to a reusable layer reveal.
    const updateScrollRevealLayers = () => {
        document.querySelectorAll("[data-scroll-reveal]").forEach((layer) => {
            const section = layer.closest("section");
            if (!section) return;

            const sectionLeft = section.getBoundingClientRect().left;
            const sectionWidth = section.getBoundingClientRect().width;
            const sectionProgress = clamp(
                0.5 - sectionLeft / (sectionWidth * 2),
                0,
                1
            );
            const distanceFromCenter = Math.abs(sectionProgress - 0.5) * 2;
            const easedCenterDistance =
                distanceFromCenter * distanceFromCenter * (3 - 2 * distanceFromCenter);
            const hiddenDistance = Number(layer.dataset.revealDistance || 28);
            const restOffset = parseFloat(
                getComputedStyle(layer).getPropertyValue("--reveal-rest-offset")
            ) || 0;
            const rotation = sectionProgress <= 0.5
                ? 270 + sectionProgress * 180
                : (sectionProgress - 0.5) * 180;
            const translateY =
                hiddenDistance * easedCenterDistance +
                restOffset * (1 - easedCenterDistance);

            layer.style.transform =
                `translate3d(0, ${translateY}%, 0) rotate(${rotation}deg)`;

            if (layer.dataset.revealFade !== undefined) {
                layer.style.opacity = 1 - easedCenterDistance;
            }
        });
    };

    let aboutMarqueeTimelines = [];

    const setupAboutMarqueeTimelines = () => {
        aboutMarqueeTimelines.forEach(({ timeline }) => timeline.kill());
        aboutMarqueeTimelines = [];

        const lines = scroller.querySelectorAll("section.about [data-about-marquee-line]");
        if (!window.gsap || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            if (window.gsap) window.gsap.set(lines, { x: 0 });
            return;
        }

        scroller.querySelectorAll("section.about").forEach((section) => {
            const marqueeLines = section.querySelectorAll("[data-about-marquee-line]");
            if (marqueeLines.length < 2) return;

            const travel = Math.max(window.innerWidth * 0.18, 120);
            const timeline = window.gsap.timeline({ paused: true });
            timeline
                .fromTo(marqueeLines[0], { x: travel }, {
                    x: -travel,
                    duration: 1,
                    ease: "none",
                }, 0)
                .fromTo(marqueeLines[1], { x: -travel }, {
                    x: travel,
                    duration: 1,
                    ease: "none",
                }, 0);

            aboutMarqueeTimelines.push({ section, timeline });
        });
    };

    const updateAboutMarqueeTimelines = () => {
        const start = window.innerWidth * 0.9;
        const end = window.innerWidth * 0.15;

        aboutMarqueeTimelines.forEach(({ section, timeline }) => {
            const sectionLeft = section.getBoundingClientRect().left;
            timeline.progress(clamp((start - sectionLeft) / (start - end), 0, 1));
        });
    };

    const boundOfferingsSliders = new WeakSet();

    const setupOfferingsSliders = () => {
        scroller.querySelectorAll(".offerings-slider").forEach((slider) => {
            const section = slider.closest("section");
            const slides = Array.from(slider.querySelectorAll(".offer-slide"));
            const paginations = slides.map((slide) => slide.querySelector(".offerings-pagination"));
            if (!slides.length || paginations.some((pagination) => !pagination)) return;

            let activeIndex = Math.max(0, slides.findIndex((slide) => slide.classList.contains("is-active")));
            const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

            const dotsBySlide = paginations.map((pagination) => {
                pagination.replaceChildren();
                return slides.map((slide, index) => {
                    const dot = document.createElement("button");
                    dot.className = "offerings-dot";
                    dot.type = "button";
                    dot.setAttribute("aria-label", `Show slide ${index + 1}`);
                    dot.setAttribute("aria-current", String(index === activeIndex));
                    pagination.appendChild(dot);
                    return dot;
                });
            });

            slides.forEach((slide, index) => {
                const active = index === activeIndex;
                slide.classList.toggle("is-active", active);
                slide.setAttribute("aria-hidden", String(!active));
                slide.inert = !active;
                if (window.gsap) {
                    window.gsap.set(slide, {
                        autoAlpha: active ? 1 : 0,
                        x: 0,
                        zIndex: active ? 1 : 0,
                    });
                } else {
                    slide.style.visibility = active ? "visible" : "hidden";
                }
            });

            const showSlide = (nextIndex) => {
                const resolvedIndex = (nextIndex + slides.length) % slides.length;
                if (resolvedIndex === activeIndex) return;

                const outgoing = slides[activeIndex];
                const incoming = slides[resolvedIndex];
                const direction = resolvedIndex > activeIndex ? 1 : -1;

                outgoing.classList.remove("is-active");
                outgoing.setAttribute("aria-hidden", "true");
                outgoing.inert = true;
                incoming.classList.add("is-active");
                incoming.setAttribute("aria-hidden", "false");
                incoming.inert = false;
                dotsBySlide.forEach((dots) => {
                    dots.forEach((dot, index) => dot.setAttribute("aria-current", String(index === resolvedIndex)));
                });

                if (!window.gsap || reducedMotion.matches) {
                    if (window.gsap) {
                        window.gsap.set(outgoing, { autoAlpha: 0, x: -24 * direction, zIndex: 0 });
                        window.gsap.set(incoming, { autoAlpha: 1, x: 0, zIndex: 1 });
                    } else {
                        outgoing.style.visibility = "hidden";
                        incoming.style.visibility = "visible";
                    }
                } else {
                    window.gsap.set(incoming, { autoAlpha: 0, x: 42 * direction, zIndex: 2 });
                    window.gsap.to(outgoing, {
                        autoAlpha: 0,
                        x: -32 * direction,
                        duration: 0.32,
                        ease: "power2.in",
                        overwrite: true,
                        onComplete: () => window.gsap.set(outgoing, { x: 0, zIndex: 0 }),
                    });
                    window.gsap.to(incoming, {
                        autoAlpha: 1,
                        x: 0,
                        duration: 0.55,
                        ease: "power3.out",
                        overwrite: true,
                        delay: 0.05,
                    });

                    window.gsap.fromTo(incoming.querySelectorAll(".offer-slide-copy > *"), {
                        autoAlpha: 0,
                        y: 18,
                    }, {
                        autoAlpha: 1,
                        y: 0,
                        duration: 0.4,
                        stagger: 0.07,
                        ease: "power2.out",
                        delay: 0.12,
                        overwrite: true,
                    });
                    window.gsap.fromTo(incoming.querySelector(".offer-slide-art img"), {
                        scale: 0.9,
                    }, {
                        scale: 1,
                        duration: 0.65,
                        ease: "power3.out",
                        overwrite: true,
                    });
                }

                activeIndex = resolvedIndex;
            };

            if (!boundOfferingsSliders.has(slider)) {
                slides.forEach((slide) => {
                    slide.querySelector(".offerings-previous")?.addEventListener("click", () => showSlide(activeIndex - 1));
                    slide.querySelector(".offerings-next")?.addEventListener("click", () => showSlide(activeIndex + 1));
                });
                boundOfferingsSliders.add(slider);
            }
            dotsBySlide.forEach((dots) => {
                dots.forEach((dot, index) => dot.addEventListener("click", () => showSlide(index)));
            });
        });
    };

    const setupGoalsMapViewer = () => {
        const dialog = document.querySelector(".goals-map-dialog");
        const viewer = dialog?.querySelector(".goals-map-viewer");
        const frame = dialog?.querySelector(".goals-map-frame");
        const image = dialog?.querySelector(".goals-map-full");
        const zoomOut = dialog?.querySelector(".map-zoom-out");
        const zoomReset = dialog?.querySelector(".map-zoom-reset");
        const zoomIn = dialog?.querySelector(".map-zoom-in");
        const closeButton = dialog?.querySelector(".map-close");
        if (!dialog || !viewer || !frame || !image || !zoomOut || !zoomReset || !zoomIn || !closeButton) return;

        let zoom = 1;
        let offsetX = 0;
        let offsetY = 0;
        let dragStart = null;
        let opener = null;

        const renderZoom = () => {
            image.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`;
            zoomReset.textContent = `${Math.round(zoom * 100)}%`;
            zoomOut.disabled = zoom <= 1;
            zoomIn.disabled = zoom >= 3;
        };

        const openViewer = (button) => {
            opener = button;
            zoom = 1;
            offsetX = 0;
            offsetY = 0;
            renderZoom();
            dialog.showModal();

            if (window.gsap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                window.gsap.fromTo(viewer, {
                    autoAlpha: 0,
                    scale: 0.58,
                    rotation: -2,
                }, {
                    autoAlpha: 1,
                    scale: 1,
                    rotation: 0,
                    duration: 0.48,
                    ease: "power3.out",
                    clearProps: "transform",
                });
            }
            closeButton.focus();
        };

        const closeViewer = () => {
            if (!dialog.open) return;
            const finishClose = () => {
                dialog.close();
                opener?.focus();
            };

            if (window.gsap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                window.gsap.to(viewer, {
                    autoAlpha: 0,
                    scale: 0.72,
                    duration: 0.22,
                    ease: "power2.in",
                    onComplete: finishClose,
                });
            } else {
                finishClose();
            }
        };

        const changeZoom = (amount) => {
            zoom = clamp(Math.round((zoom + amount) * 100) / 100, 1, 3);
            if (zoom === 1) {
                offsetX = 0;
                offsetY = 0;
            }
            renderZoom();
        };

        scroller.addEventListener("click", (event) => {
            const button = event.target instanceof Element
                ? event.target.closest(".goals-map-button")
                : null;
            if (!button) return;
            openViewer(button);
        });

        closeButton.addEventListener("click", closeViewer);
        zoomOut.addEventListener("click", () => changeZoom(-0.25));
        zoomIn.addEventListener("click", () => changeZoom(0.25));
        zoomReset.addEventListener("click", () => {
            zoom = 1;
            offsetX = 0;
            offsetY = 0;
            renderZoom();
        });

        dialog.addEventListener("click", (event) => {
            if (event.target === dialog) closeViewer();
        });

        dialog.addEventListener("cancel", (event) => {
            event.preventDefault();
            closeViewer();
        });

        frame.addEventListener("wheel", (event) => {
            event.preventDefault();
            changeZoom(event.deltaY < 0 ? 0.1 : -0.1);
        }, { passive: false });

        frame.addEventListener("pointerdown", (event) => {
            if (zoom <= 1) return;
            dragStart = { x: event.clientX - offsetX, y: event.clientY - offsetY };
            frame.classList.add("is-dragging");
            frame.setPointerCapture(event.pointerId);
        });

        frame.addEventListener("pointermove", (event) => {
            if (!dragStart) return;
            offsetX = event.clientX - dragStart.x;
            offsetY = event.clientY - dragStart.y;
            renderZoom();
        });

        const endDrag = () => {
            dragStart = null;
            frame.classList.remove("is-dragging");
        };
        frame.addEventListener("pointerup", endDrag);
        frame.addEventListener("pointercancel", endDrag);

        dialog.addEventListener("close", () => {
            zoom = 1;
            offsetX = 0;
            offsetY = 0;
            renderZoom();
        });
    };

    addBackdropLayers();

    //function for duplicating sections at end for infinite scroll
    const setupScroll = () => {
        //first remove any clone sections from calculations (we only want original html sections)
        scroller
            .querySelectorAll(".clone-section")
            .forEach((clone) => clone.remove());
        const originalSections = Array.from(
            scroller.querySelectorAll("section:not(.clone-section)")
        );

        //if post clone removal, length is more than 0, set those as what we use for calc
        const templateSections =
            originalSections.length > 0 ? originalSections : sections;

        //calc width of all sections combined
        let sequenceWidth = 0;
        templateSections.forEach((section) => {
            sequenceWidth += parseFloat(window.getComputedStyle(section).width);
        });

        // Clone complete sequences on both sides so the track can loop.
        for (let i = 0; i < bufferSize; i++) {
            templateSections.slice().reverse().forEach((section, index) => {
                const clone = section.cloneNode(true);
                clone.classList.add("clone-section");
                clone.setAttribute("data-clone-index", `-${i + 1}-${index}`);
                scroller.prepend(clone);

            });
        };

        if (originalSections.length === 0) {
            templateSections.forEach((section,index) => {
                const clone = section.cloneNode(true);
                clone.setAttribute("data-clone-index",`0-${index}`);
                scroller.appendChild(clone);
            })
        }

        //cloning on both ends for smooth transition starts now (right side)
        for (let i = 0; i < bufferSize; i++) {
            templateSections.forEach((section, index) => {
                const clone = section.cloneNode(true);
                clone.classList.add("clone-section");
                clone.setAttribute("data-clone-index", `${i + 1}-${index}`);
                scroller.appendChild(clone);

            });
        };

        scroller.style.width = `${sequenceWidth * (1 + bufferSize * 2)}px`;
        targetScrollX = sequenceWidth * bufferSize;
        currentScrollX = targetScrollX;
        scroller.style.transform = `translateX(-${currentScrollX}px)`;

        log("setup complete", {
            sequenceWidth,
            totalSections: scroller.querySelectorAll("section").length,
            startOffset: currentScrollX,
        });

        return sequenceWidth;
    };

    //scroll never stop by adding more scroll (if past last or first section)
    const checkBoundaryAndReset = (sequenceWidth) => {
        
        //too far right
        if (currentScrollX > sequenceWidth * (bufferSize + 0.5)) {
            targetScrollX -= sequenceWidth;
            currentScrollX -= sequenceWidth;
            scroller.style.transform = `translateX(-${currentScrollX}px)`;
            return true;
        } 

        //too far left
        if (currentScrollX < sequenceWidth * (bufferSize - 0.5)) {
            targetScrollX += sequenceWidth;
            currentScrollX += sequenceWidth;
            scroller.style.transform = `translateX(-${currentScrollX}px)`;
            return true;
        } 

        return false;
    };

    //update progress bar at top based on these scroll loop logic
    const updateProgress = (sequenceWidth, forceReset = false) => {
        //base is center of loop
        const basePosition = sequenceWidth * bufferSize;
        //position relative to base value 
        const currentPosition = (currentScrollX - basePosition) % sequenceWidth;

        const normalizedPosition =
            (currentPosition + sequenceWidth) % sequenceWidth;
        const percentage = (normalizedPosition / sequenceWidth) * 100;

        const isWrapping =
        (lastPercentage > 80 && percentage < 20) ||
        (lastPercentage < 20 && percentage > 80) ||
        forceReset;

        //progressCounter.textContent = `${Math.round(percentage)}`
        targetProgressScale = percentage / 100;

        if (isWrapping) {
            currentProgressScale = targetProgressScale;
            progressBar.style.transform = `scaleX(${currentProgressScale})`
        }

        lastPercentage = percentage;

    };

    //larping is gradual move towards target
    let sequenceWidth = 0;

    const animate = (forceProgressReset = false) => {
        currentScrollX = larp(currentScrollX, targetScrollX, smoothFactor);
        scroller.style.transform = `translateX(-${currentScrollX}px)`;
        updateAboutMarqueeTimelines();
        updateScrollRevealLayers();
        updateParallaxLayers();

        updateProgress(sequenceWidth, forceProgressReset);

        if(!forceProgressReset) {
            currentProgressScale = larp (
                currentProgressScale,
                targetProgressScale,
                smoothFactor
            );

            progressBar.style.transform = `scaleX(${currentProgressScale})`
        }

        if(Math.abs(targetScrollX - currentScrollX) < 0.01) {
            isAnimating = false;
        } else {
            requestAnimationFrame(() => animate())
        }
    };

    //scrolling response (touch and mouse)
    sequenceWidth = setupScroll();
    setupOfferingsSliders();
    setupGoalsMapViewer();
    setupAboutMarqueeTimelines();
    updateAboutMarqueeTimelines();
    updateProgress(sequenceWidth, true);
    updateScrollRevealLayers();
    updateParallaxLayers();
    progressBar.style.transform = `scaleX(${currentProgressScale})`;

    let resizeTimer;
    window.addEventListener("resize", () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
            const oldSequenceWidth = sequenceWidth;
            const oldPosition = currentScrollX - oldSequenceWidth * bufferSize;
            const progress = ((oldPosition % oldSequenceWidth) + oldSequenceWidth) % oldSequenceWidth / oldSequenceWidth;

            sequenceWidth = setupScroll();
            setupOfferingsSliders();
            setupAboutMarqueeTimelines();
            currentScrollX = sequenceWidth * bufferSize + progress * sequenceWidth;
            targetScrollX = currentScrollX;
            scroller.style.transform = `translateX(-${currentScrollX}px)`;
            updateAboutMarqueeTimelines();
            updateProgress(sequenceWidth, true);
            updateScrollRevealLayers();
            updateParallaxLayers();
            progressBar.style.transform = `scaleX(${currentProgressScale})`;
            isAnimating = false;
        }, 100);
    });

    const navigateToSection = (href) => {
        const sectionIndex = sections.findIndex((section) => `#${section.id}` === href);
        if (sectionIndex < 0) return false;

        const sectionOffset = sections
            .slice(0, sectionIndex)
            .reduce(
                (offset, section) =>
                    offset + parseFloat(window.getComputedStyle(section).width),
                0
            );

        targetScrollX = sequenceWidth * bufferSize + sectionOffset;
        history.replaceState(null, "", href);

        if (!isAnimating) {
            isAnimating = true;
            requestAnimationFrame(() => animate());
        }

        return true;
    };

    document.querySelectorAll(".nav-links a, .offer-contact-link").forEach((link) => {
        link.addEventListener("click", (event) => {
            const href = link.getAttribute("href");
            if (!href?.startsWith("#") || !navigateToSection(href)) return;
            event.preventDefault();
        });
    });

    const canScrollSectionContent = (target, deltaY) => {
        if (!(target instanceof Element)) return false;
        const panel = target.closest(".section-content-layout, .about-grid");
        if (!panel || panel.scrollHeight <= panel.clientHeight) return false;

        return deltaY < 0
            ? panel.scrollTop > 0
            : panel.scrollTop + panel.clientHeight < panel.scrollHeight;
    };

    container.addEventListener("wheel", (e) => {
        if (canScrollSectionContent(e.target, e.deltaY)) return;
        e.preventDefault();
        targetScrollX += e.deltaY;

        log("wheel", {
            deltaY: e.deltaY,
            targetScrollX,
            currentScrollX,
        });

        const needReset = checkBoundaryAndReset(sequenceWidth);

        if (!isAnimating) {
            isAnimating = true;
            requestAnimationFrame(()=> animate(needReset));
        }
    },
    { passive: false }
    );

    container.addEventListener("touchstart", (e) => {
        isDown = true;
        lastTouchX= e.touches[0].clientX;
        lastTouchY = e.touches[0].clientY;
        lastTouchTime = Date.now();
        targetScrollX = currentScrollX;
        log("touchstart", {
            isDown,
            lastTouchX,
            targetScrollX,
        });
    });

    container.addEventListener("touchmove", (e) => {
        if (!isDown) return;

        const currentTouchX = e.touches[0].clientX;
        const currentTouchY = e.touches[0].clientY;
        const horizontalDelta = lastTouchX - currentTouchX;
        const verticalDelta = lastTouchY - currentTouchY;
        const currentTime = Date.now();
        const panel = e.target instanceof Element
            ? e.target.closest(".section-content-layout, .about-grid")
            : null;
        const panelCanScroll = panel && panel.scrollHeight > panel.clientHeight && (
            verticalDelta > 0
                ? panel.scrollTop + panel.clientHeight < panel.scrollHeight
                : verticalDelta < 0 && panel.scrollTop > 0
        );

        if (Math.abs(verticalDelta) > Math.abs(horizontalDelta) && panelCanScroll) {
            lastTouchX = currentTouchX;
            lastTouchY = currentTouchY;
            lastTouchTime = currentTime;
            touchVelocity = 0;
            return;
        }

        e.preventDefault();
        const touchDelta =
            Math.abs(horizontalDelta) > Math.abs(verticalDelta)
                ? horizontalDelta
                : verticalDelta;

        targetScrollX += touchDelta * touchSensitivity;

        const timeDelta = currentTime - lastTouchTime;
        if (timeDelta > 0) {
            touchVelocity = (touchDelta / timeDelta) * 15;
        }

        lastTouchX = currentTouchX;
        lastTouchY = currentTouchY;
        lastTouchTime = currentTime;

        const needReset = checkBoundaryAndReset(sequenceWidth);

        log("touch", {
            isDown,
            touchDelta,
            timeDelta,
            targetScrollX,
            currentTouchX,
            touchVelocity,
            needReset
        });

        if (!isAnimating) {
            isAnimating = true;
            requestAnimationFrame(()=> animate(needReset));
        }
    });

    container.addEventListener("touchend", () => {
        isDown = false;
        log("touchend", {
            isDown,
        });
        

        if(Math.abs(touchVelocity) > 0.01) {
            targetScrollX += touchVelocity * 20;

            const decayVelocity = () => {
                touchVelocity *= 0.95;

                if(Math.abs(touchVelocity) > 0.01) {
                    targetScrollX += touchVelocity;
                    const needsReset = checkBoundaryAndReset(sequenceWidth);

                    if (needsReset) {
                        updateProgress(sequenceWidth,true);
                    }

                    requestAnimationFrame(decayVelocity);
                }
            };

            requestAnimationFrame(decayVelocity);
        } 
    },{ passive: false }
    );
});
