/* Slick Slider Vanilla JS rewrite. Original project by Ken Wheeler; MIT License. */
(function (root, factory) {
    'use strict';
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else if (typeof define === 'function' && define.amd) define([], factory);
    else root.Slick = factory();
}(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';
    var defaults = {
        accessibility:true, adaptiveHeight:false, arrows:true, autoplay:false, autoplaySpeed:3000,
        centerMode:false, centerPadding:'50px', cssEase:'ease', dots:false, dotsClass:'slick-dots',
        draggable:true, fade:false, focusOnSelect:false, focusOnChange:false, infinite:true,
        initialSlide:0, lazyLoad:'ondemand', pauseOnHover:true, pauseOnFocus:true,
        responsive:null, mobileFirst:false, respondTo:'window', rtl:false, slide:'',
        slidesToShow:1, slidesToScroll:1, speed:500, swipe:true, touchThreshold:5,
        useCSS:true, variableWidth:false, vertical:false, verticalSwiping:false,
        waitForAnimate:true, zIndex:1000,
        prevArrow:'<button class="slick-prev" aria-label="Previous" type="button">Previous</button>',
        nextArrow:'<button class="slick-next" aria-label="Next" type="button">Next</button>'
    };
    var slideAttributes = ['class', 'style', 'aria-hidden', 'data-slick-index'];
    var focusableSelector = 'a[href],area[href],input:not([disabled]),select:not([disabled]),' +
        'textarea:not([disabled]),button:not([disabled]),iframe,[tabindex],' +
        'audio[controls],video[controls],summary';

    function emit(el, name, detail) { el.dispatchEvent(new CustomEvent(name, {bubbles:true, detail:detail})); }
    function rememberSlide(slide) {
        return slideAttributes.reduce(function (state, attribute) {
            state[attribute] = slide.getAttribute(attribute);
            return state;
        }, {});
    }    function restoreAttribute(element, name, value) {
        if (value === null) element.removeAttribute(name);
        else element.setAttribute(name, value);
    }
    function positiveInteger(value, fallback) {
        var number = Number(value);
        return Number.isFinite(number) && number > 0 ? Math.max(1, Math.floor(number)) : fallback;
    }
    function make(value) {
        if (value && value.nodeType === 1) return value;
        if (typeof value !== 'string') return null;
        var t = document.createElement('template'); t.innerHTML = value.trim(); return t.content.firstElementChild;
    }
    function target(value, fallback) {
        if (value && value.nodeType === 1) return value;
        if (typeof value === 'string') { try { return document.querySelector(value) || fallback; } catch (e) {} }
        return fallback;
    }
    function Slick(element, options) {
        if (!(this instanceof Slick)) return new Slick(element, options);
        if (typeof element === 'string') element = document.querySelector(element);
        if (!element || element.nodeType !== 1) throw new TypeError('Slick requires a DOM element');
        if (element.slick && !element.slick.unslicked) return element.slick;
        var data = {};
        if (element.hasAttribute('data-slick')) data = JSON.parse(element.getAttribute('data-slick'));
        this.element = element; this.options = Object.assign({}, defaults, data, options || {});
        this.originalOptions = Object.assign({}, this.options);
        this._cacheResponsivePoints();
        this.originalChildren = Array.from(element.children);
        this._tabIndexState = new Map();
        this.originalSlideState = new Map(this.originalChildren.map(function (node) {
            return [node, rememberSlide(node)];
        }));
        this.originalClass = element.getAttribute('class'); this.originalStyle = element.getAttribute('style');
        this.originalDir = element.getAttribute('dir'); this.listeners = []; this.generated = [];
        this.currentSlide = Math.max(0, Number(this.options.initialSlide) || 0);
        this.animating = false; this._changePending = false;
        this.unslicked = false; this.paused = !this.options.autoplay;
        this.interrupted = false; this.focussed = false; this._timer = null; this._transitionTimer = null;
        this._resizeTimer = null; this._touch = null; this._breakpoint = null;
        this.slides = this.originalChildren.filter(function (node) {
            return !node.matches('.slick-arrow,.slick-dots') && (!this.options.slide || node.matches(this.options.slide));
        }, this);
        this.slideCount = this.slides.length; this._init(); element.slick = this;
    }
    Slick.defaults = defaults;
    Slick.prototype._cacheResponsivePoints = function () {
        var points = this.originalOptions.responsive;
        var mobileFirst = !!this.originalOptions.mobileFirst;
        this._responsivePoints = Array.isArray(points) ? points.map(function (point) {
            var breakpoint = Number(point && point.breakpoint);
            return Number.isFinite(breakpoint) ? {breakpoint:breakpoint, settings:point.settings} : null;
        }).filter(Boolean).sort(function (a, b) {
            return mobileFirst ? a.breakpoint - b.breakpoint : b.breakpoint - a.breakpoint;
        }) : [];
    };
    Slick.prototype._on = function (node, type, fn, options) {
        node.addEventListener(type, fn, options || false); this.listeners.push([node,type,fn,options || false]);
    };
    Slick.prototype._removeListeners = function (nodes) {
        var targets = nodes ? new Set(nodes) : null;
        var retained = [];
        this.listeners.forEach(function (entry) {
            if (!targets || targets.has(entry[0])) entry[0].removeEventListener(entry[1], entry[2], entry[3]);
            else retained.push(entry);
        });
        this.listeners = retained;
    };
    Slick.prototype._show = function () {
        return positiveInteger(this.options.slidesToShow, 1);
    };
    Slick.prototype._scroll = function () {
        return positiveInteger(this.options.slidesToScroll, 1);
    };
    Slick.prototype._init = function () {
        this.element.classList.add('slick-slider','slick-initialized');
        if (this.options.rtl) this.element.setAttribute('dir','rtl');
        if (this.options.vertical) this.element.classList.add('slick-vertical');
        if (this.options.dots) this.element.classList.add('slick-dotted');
        this.list = document.createElement('div'); this.list.className = 'slick-list';
        this.list.style.cssText = 'position:relative;overflow:hidden';
        this.track = document.createElement('div'); this.track.className = 'slick-track';
        this.track.style.cssText = 'display:flex;will-change:transform';
        this.slides.forEach(function (slide, i) { slide.classList.add('slick-slide'); slide.setAttribute('data-slick-index',i); });
        this._buildClones(); this.element.appendChild(this.list); this.list.appendChild(this.track);
        this._buildControls(); if (this.slideCount) this.currentSlide %= this.slideCount;
        this._dimensions(); this._bind(); this._responsive(true); this._position(false); this._classes(); this._lazyLoad();
        if (this.options.autoplay) this.play(); emit(this.element,'init',{slick:this});
    };
    Slick.prototype._buildClones = function () {
        var cloneCount = this.options.infinite && !this.options.fade && this.slideCount > this._show()
            ? this._show() : 0;
        var leading = document.createDocumentFragment();
        var trailing = document.createDocumentFragment();

        for (var i = 0; i < this.slideCount; i++) {
            this.slides[i].classList.add('slick-slide');
            this.slides[i].setAttribute('data-slick-index', i);
        }

        for (var cloneIndex = 0; cloneIndex < cloneCount; cloneIndex++) {
            var beforeIndex = this.slideCount - cloneCount + cloneIndex;
            var before = this.slides[beforeIndex].cloneNode(true);
            var after = this.slides[cloneIndex].cloneNode(true);
            this._prepareClone(before, beforeIndex - this.slideCount);
            this._prepareClone(after, cloneIndex + this.slideCount);
            leading.appendChild(before);
            trailing.appendChild(after);
        }

        var children = document.createDocumentFragment();
        children.appendChild(leading);
        for (var slideIndex = 0; slideIndex < this.slideCount; slideIndex++) {
            children.appendChild(this.slides[slideIndex]);
        }
        children.appendChild(trailing);
        this.track.replaceChildren(children);
        this._leadingCloneCount = cloneCount;
    };
    Slick.prototype._prepareClone = function (clone, index) {
        clone.classList.add('slick-cloned');
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach(function (node) { node.removeAttribute('id'); });
        clone.querySelectorAll(focusableSelector).forEach(function (node) {
            node.setAttribute('tabindex', '-1');
        });
        clone.setAttribute('aria-hidden', 'true');
        clone.setAttribute('data-slick-index', index);
    };
    Slick.prototype._buildControls = function () {
        var host=target(this.options.appendArrows,this.element);
        if (this.options.arrows && this.slideCount>this._show()) {
            this.prevArrow=make(this.options.prevArrow); this.nextArrow=make(this.options.nextArrow);
            if (this.prevArrow && this.nextArrow) {
                this.prevArrow.classList.add('slick-arrow','slick-prev'); this.nextArrow.classList.add('slick-arrow','slick-next');
                host.append(this.prevArrow,this.nextArrow); this.generated.push(this.prevArrow,this.nextArrow);
            }
        }
        if (this.options.dots && this.slideCount>this._show()) {
            var dots=document.createElement('ul'); dots.className=this.options.dotsClass;
            var n=Math.ceil((this.options.infinite?this.slideCount:this.slideCount-this._show()+1)/this._scroll());
            var items = document.createDocumentFragment();
            for(var i=0;i<n;i++){var li=document.createElement('li'),b=document.createElement('button');b.type='button';b.textContent=String(i+1);li.appendChild(b);items.appendChild(li);}
            dots.appendChild(items);
            this.dots=dots; target(this.options.appendDots,this.element).appendChild(dots); this.generated.push(dots);
        }
        this._bindControls();
    };
    Slick.prototype._bindControls = function () {
        var self = this;
        if (this.prevArrow) this._on(this.prevArrow, 'click', function (event) {
            event.preventDefault(); self.prev();
        });
        if (this.nextArrow) this._on(this.nextArrow, 'click', function (event) {
            event.preventDefault(); self.next();
        });
        if (this.dots) this._on(this.dots, 'click', function (event) {
            var button = event.target.closest('button');
            if (!button || !self.dots.contains(button)) return;
            var index = Array.prototype.indexOf.call(self.dots.children, button.parentNode);
            if (index >= 0) self.goTo(index * self._scroll());
        });
    };
    Slick.prototype._dimensions = function () {
        var count = Math.max(1, this.track.children.length), show = this._show();
        this.track.style.flexDirection = this.options.vertical ? 'column' : 'row';
        if (this.options.vertical) this.track.style.height = (100 * count / show) + '%';
        else this.track.style.width = (100 * count / show) + '%';
        var slides = this.track.children;
        for (var i = 0; i < slides.length; i++) {
            var slide = slides[i];
            if (this.options.fade) {
                slide.style.position = 'absolute';
                slide.style.inset = '0';
                slide.style.width = '100%';
                slide.style.opacity = '0';
                slide.style.transition = 'opacity ' + this.options.speed + 'ms ' + this.options.cssEase;
            } else {
                slide.style.flex = '0 0 ' + (100 / count) + '%';
                slide.style.minWidth = '0';
                if (this.options.vertical) slide.style.minHeight = '0';
            }
        }
        if (this.options.centerMode && !this.options.vertical) this.list.style.padding = '0 ' + this.options.centerPadding;
        if (this.options.adaptiveHeight && this.slides[this.currentSlide]) this.list.style.height = this.slides[this.currentSlide].offsetHeight + 'px';
    };
    Slick.prototype._slideOffset = function (slideIndex) {
        var size = this.options.vertical ? this.list.clientHeight / this._show() : this.list.clientWidth / this._show();
        var index = slideIndex === undefined ? this.currentSlide : slideIndex;
        var distance = (this._leadingCloneCount + index) * size;
        if (this.options.rtl && !this.options.vertical) distance = -distance;
        return -distance;
    };
    Slick.prototype._position = function (animate, slideIndex) {
        if(!this.track)return;
        this.track.style.transition=animate&&this.options.useCSS!==false?'transform '+this.options.speed+'ms '+this.options.cssEase:'none';
        if(this.options.fade){this.slides.forEach(function(s,i){s.style.zIndex=i===this.currentSlide?this.options.zIndex:this.options.zIndex-1;s.style.opacity=i===this.currentSlide?'1':'0';},this);return;}
        var offset=this._slideOffset(slideIndex);
        this.track.style.transform=this.options.vertical?'translate3d(0,'+offset+'px,0)':'translate3d('+offset+'px,0,0)';
        if(this.options.adaptiveHeight&&this.slides[this.currentSlide])this.list.style.height=this.slides[this.currentSlide].offsetHeight+'px';
    };
    Slick.prototype._setSlideAccessibility = function (slide, active) {
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
        if (!this.options.accessibility) return;

        var descendants = slide.querySelectorAll(focusableSelector);
        var self = this;
        function updateTabIndex(node) {
            if (!self._tabIndexState.has(node)) {
                self._tabIndexState.set(node, node.getAttribute('tabindex'));
            }
            if (!active) {
                node.setAttribute('tabindex', '-1');
            } else {
                var originalTabIndex = self._tabIndexState.get(node);
                if (originalTabIndex === null) node.removeAttribute('tabindex');
                else node.setAttribute('tabindex', originalTabIndex);
            }
        }
        if (slide.matches(focusableSelector)) updateTabIndex(slide);
        for (var i = 0; i < descendants.length; i++) updateTabIndex(descendants[i]);
    };
    Slick.prototype._classes = function () {
        var self=this, show=this._show(), count=this.slideCount, current=this.currentSlide;
        var trackSlides = this.track.children;
        for (var i = 0; i < trackSlides.length; i++) {
            var slide = trackSlides[i];
            var index = Number(slide.getAttribute('data-slick-index'));
            var clone = slide.classList.contains('slick-cloned');
            var active = index >= current && index < current + show && !clone;
            slide.classList.toggle('slick-active', active);
            slide.classList.toggle('slick-current', index === current && !clone);
            slide.classList.toggle('slick-center', self.options.centerMode && index === current && !clone);
            if (!clone) this._setSlideAccessibility(slide, active);
        }
        if (this.dots) {
            var dotItems = this.dots.children;
            var activeDot = Math.floor(current / this._scroll());
            for (var dotIndex = 0; dotIndex < dotItems.length; dotIndex++) {
                var item = dotItems[dotIndex];
                var isActive = dotIndex === activeDot;
                item.classList.toggle('slick-active', isActive);
                var button = item.firstElementChild;
                if (button) {
                    button.setAttribute('aria-selected', isActive ? 'true' : 'false');
                    button.tabIndex = isActive ? 0 : -1;
                }
            }
        }
        if(this.prevArrow){var start=!this.options.infinite&&current===0,end=!this.options.infinite&&current>=count-show;
            this.prevArrow.classList.toggle('slick-disabled',start);this.nextArrow.classList.toggle('slick-disabled',end);
            this.prevArrow.setAttribute('aria-disabled',start?'true':'false');this.nextArrow.setAttribute('aria-disabled',end?'true':'false');}
    };
    Slick.prototype._bind = function () {
        var self=this;
        this._on(this.list,'keydown',function(e){if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
            if(e.key==='ArrowLeft'){e.preventDefault();self.options.rtl?self.next():self.prev();}
            if(e.key==='ArrowRight'){e.preventDefault();self.options.rtl?self.prev():self.next();}});
        if(this.options.focusOnSelect)this._on(this.track,'click',function(e){var s=e.target.closest('.slick-slide');if(s)self.goTo(Number(s.getAttribute('data-slick-index')));});
        if(this.options.pauseOnHover){this._on(this.list,'mouseenter',function(){self.interrupted=true;});this._on(this.list,'mouseleave',function(){self.interrupted=false;});}
        if(this.options.pauseOnFocus){this._on(this.element,'focusin',function(){self.focussed=true;});this._on(this.element,'focusout',function(){self.focussed=false;});}
        this._on(this.track, 'transitionend', function (event) {
            if (event.target === self.track && self.animating) self._finish();
        });
        this._on(this.list, 'touchstart', function (event) {
            if (!self.options.swipe || !event.touches.length) return;
            var point = event.touches[0];
            self._touch = {x:point.clientX, y:point.clientY, offset:self._slideOffset(), time:Date.now(), dragging:false, pointer:'touch'};
        }, {passive:true});
        this._on(this.list, 'touchmove', function (event) { self._swipeMove(event); }, {passive:false});
        this._on(this.list, 'touchcancel', function () {
            if (self._touch && self._touch.dragging) self._position(true);
            self._touch = null;
        }, {passive:true});
        this._on(this.list, 'mousedown', function (event) {
            if (!self.options.swipe || !self.options.draggable || event.button !== 0) return;
            event.preventDefault();
            self._touch = {x:event.clientX, y:event.clientY, offset:self._slideOffset(), time:Date.now(), dragging:false, pointer:'mouse'};
        });
        this._on(window, 'mousemove', function (event) {
            if (self._touch && self._touch.pointer === 'mouse') self._swipeMove(event);
        });
        this._on(window, 'mouseup', function (event) {
            if (self._touch && self._touch.pointer === 'mouse') self._swipeEnd(event);
        });
        this._on(this.list, 'touchend', function (event) { self._swipeEnd(event); });
        this._on(window, 'resize', function () {
            clearTimeout(self._resizeTimer);
            self._resizeTimer = setTimeout(function () {
                var breakpointChanged = self._responsive(false);
                if (!self.unslicked && !breakpointChanged) {
                    self._dimensions();
                    self._position(false);
                }
            }, 80);
        });
        if(typeof ResizeObserver!=='undefined'){this._observer=new ResizeObserver(function(){self._dimensions();self._position(false);});this._observer.observe(this.element);}
    };
    Slick.prototype._swipeMove = function (event) {
        if (!this._touch || !this.options.swipe) return;
        var start = this._touch;
        var point = event.touches && event.touches.length ? event.touches[0] : event;
        if (!Number.isFinite(point.clientX) || !Number.isFinite(point.clientY)) return;
        var vertical = this.options.vertical || this.options.verticalSwiping;
        var delta = vertical ? point.clientY - start.y : point.clientX - start.x;
        if (!start.dragging && Math.abs(delta) < 3) return;
        start.dragging = true;
        if (start.pointer === 'touch' && event.cancelable) event.preventDefault();
        var offset = start.offset + delta;
        this.track.style.transition = 'none';
        this.track.style.transform = vertical
            ? 'translate3d(0,' + offset + 'px,0)'
            : 'translate3d(' + offset + 'px,0,0)';
    };
    Slick.prototype._swipeEnd = function (event) {
        if (!this._touch) return;
        var start = this._touch;
        this._touch = null;
        if (!this.options.swipe || event.type === 'touchcancel') return;

        var point = event.changedTouches && event.changedTouches.length ? event.changedTouches[0] : event;
        if (!Number.isFinite(point.clientX) || !Number.isFinite(point.clientY)) {
            if (start.dragging) this._position(true);
            return;
        }
        var vertical = this.options.vertical || this.options.verticalSwiping;
        var delta = vertical ? point.clientY - start.y : point.clientX - start.x;
        var extent = vertical ? this.list.clientHeight : this.list.clientWidth;
        var threshold = Math.max(1, Number(this.options.touchThreshold) || 5);
        var distance = Math.abs(delta);
        var elapsed = Math.max(1, Date.now() - start.time);
        var passedDistance = distance >= extent / (threshold * 1.25);
        var flicked = distance >= Math.min(32, extent * 0.08) && distance / elapsed >= 0.35;
        if (!extent || (!passedDistance && !flicked)) {
            if (start.dragging) this._position(true);
            return;
        }

        var forward = delta < 0;
        if (this.options.rtl && !vertical) forward = !forward;
        var previousSlide = this.currentSlide;
        this._goTo(previousSlide + (forward ? this._scroll() : -this._scroll()), false, 'swipe');
        if (this.currentSlide !== previousSlide) {
            emit(this.element, 'swipe', {
                slick:this,
                direction:vertical ? (delta < 0 ? 'up' : 'down') : (delta < 0 ? 'left' : 'right')
            });
        } else if (start.dragging) {
            this._position(true);
        }
    };
    Slick.prototype._responsive = function (initial) {
        var points = this._responsivePoints;
        if (!points.length) return false;
        var width = window.innerWidth;
        if (this.options.respondTo === 'slider' || this.options.respondTo === 'min') {
            var sliderWidth = this.element.getBoundingClientRect().width;
            width = this.options.respondTo === 'slider' ? sliderWidth : Math.min(width, sliderWidth);
        }
        var mobile = !!this.originalOptions.mobileFirst;
        var match = points.find(function (point) {
            return mobile ? width > Number(point.breakpoint) : width < Number(point.breakpoint);
        });
        var bp = match ? match.breakpoint : null;
        if (bp === this._breakpoint) return false;
        this._breakpoint = bp;
        if (match && match.settings === 'unslick') {
            this.unslick(bp);
            return true;
        }
        this.options=Object.assign({},this.originalOptions,match?match.settings:{});
        if (!this.options.infinite) {
            this.currentSlide = Math.min(this.currentSlide, Math.max(0, this.slideCount - this._show()));
        }
        this._rebuild(true);
        if (!initial) emit(this.element, 'breakpoint', {slick:this, breakpoint:bp});
        return true;
    };
    Slick.prototype._normalizeIndex = function (index) {
        var maximum = this.options.infinite ? this.slideCount - 1 : Math.max(0, this.slideCount - this._show());
        return this.options.infinite
            ? ((index % this.slideCount) + this.slideCount) % this.slideCount
            : Math.max(0, Math.min(maximum, index));
    };
    Slick.prototype._goTo = function (index, dontAnimate, source) {
        if (this.unslicked || !this.slideCount || (this.animating && this.options.waitForAnimate)) return this;
        var previous = this.currentSlide;
        var requestedIndex = index;
        index = this._normalizeIndex(index);
        if (index === previous) return this;
        var transitionIndex = index;
        if (this.options.infinite && this._leadingCloneCount && !dontAnimate && Number(this.options.speed) > 0) {
            var movingForward = requestedIndex > previous || (index === 0 && previous === this.slideCount - 1);
            var movingBackward = requestedIndex < previous || (index === this.slideCount - 1 && previous === 0);
            if (index === 0 && movingForward) transitionIndex = this.slideCount;
            else if (index === this.slideCount - 1 && movingBackward) transitionIndex = -1;
        }
        emit(this.element, 'beforeChange', {slick:this, currentSlide:previous, nextSlide:index, source:source || 'api'});
        this.currentSlide = index;
        this._classes();
        this._transitionClone = transitionIndex !== index;
        this._position(!dontAnimate, transitionIndex);
        this._lazyLoad();
        this._changePending = true;
        this.animating = !dontAnimate && Number(this.options.speed) > 0;
        clearTimeout(this._transitionTimer);
        this._transitionTimer = setTimeout(this._finish.bind(this), this.animating ? Number(this.options.speed) + 30 : 0);
        return this;
    };
    Slick.prototype._finish = function () {
        if (this.unslicked || !this._changePending) return;
        this._changePending = false;
        clearTimeout(this._transitionTimer);
        this.animating = false;
        if (this._transitionClone) {
            this._transitionClone = false;
            this._position(false);
        }
        emit(this.element,'afterChange',{slick:this,currentSlide:this.currentSlide});
        if(this.options.focusOnChange&&this.slides[this.currentSlide])this.slides[this.currentSlide].focus();
        if(this.options.autoplay&&!this.paused)this.play();
    };
    Slick.prototype._loadImage = function (image) {
        var source = image.getAttribute('data-lazy');
        var self = this;
        if (image.dataset.srcset) image.srcset = image.dataset.srcset;
        if (image.dataset.sizes) image.sizes = image.dataset.sizes;
        image.addEventListener('load', function () {
            emit(self.element, 'lazyLoaded', {slick:self, image:image, source:source});
        }, {once:true});
        image.addEventListener('error', function () {
            image.classList.add('slick-lazyload-error');
            emit(self.element, 'lazyLoadError', {slick:self, image:image, source:source});
        }, {once:true});
        image.src = source;
        image.removeAttribute('data-lazy');
        image.removeAttribute('data-srcset');
        image.removeAttribute('data-sizes');
    };
    Slick.prototype._lazyLoad = function () {
        var end = Math.min(this.slideCount, this.currentSlide + this._show());
        for (var i = this.currentSlide; i < end; i++) {
            if (this.slides[i]) this.slides[i].querySelectorAll('img[data-lazy]').forEach(this._loadImage, this);
        }
    };    Slick.prototype.next = Slick.prototype.slickNext = function () {
        return this._goTo(this.currentSlide + this._scroll());
    };
    Slick.prototype.prev = Slick.prototype.slickPrev = function () {
        return this._goTo(this.currentSlide - this._scroll());
    };
    Slick.prototype.goTo = Slick.prototype.slickGoTo = function (index, dontAnimate) {
        return this._goTo(parseInt(index, 10) || 0, dontAnimate);
    };
    Slick.prototype.getCurrent = Slick.prototype.slickCurrentSlide = function () {
        return this.currentSlide;
    };
    Slick.prototype.getSlick = function () { return this; };
    Slick.prototype.getOption = Slick.prototype.slickGetOption = function (name) {
        return this.options[name];
    };
    Slick.prototype.setOption = Slick.prototype.slickSetOption = function (name, value, refresh) {
        var updates;
        if (name && typeof name === 'object') {
            updates = name;
            refresh = value;
        } else {
            updates = {};
            updates[name] = value;
        }
        Object.assign(this.options, updates);
        Object.assign(this.originalOptions, updates);
        if (Object.prototype.hasOwnProperty.call(updates, 'responsive') ||
            Object.prototype.hasOwnProperty.call(updates, 'mobileFirst')) {
            this._cacheResponsivePoints();
            this._breakpoint = null;
        }
        if (refresh) {
            if (!this.options.infinite) {
                this.currentSlide = Math.min(this.currentSlide, Math.max(0, this.slideCount - this._show()));
            } else if (this.slideCount) {
                this.currentSlide %= this.slideCount;
            }
            if (this.options.autoplay) this.play();
            else this.pause();
            this._rebuild();
        }
        return this;
    };
    Slick.prototype.pause = Slick.prototype.slickPause = function () { clearInterval(this._timer);this.paused=true;return this; };
    Slick.prototype.play = Slick.prototype.slickPlay = function () {
        clearInterval(this._timer);
        this.paused = false;
        this.options.autoplay = true;
        if (this.slideCount > this._show()) {
            var self = this;
            var delay = Math.max(1, Number(this.options.autoplaySpeed) || 3000);
            this._timer = setInterval(function () {
                if (!self.paused && !self.interrupted && !self.focussed) self.next();
            }, delay);
        }
        return this;
    };
    Slick.prototype.addSlide = Slick.prototype.slickAdd = function (markup, index, before) {
        var slide = make(markup);
        if (!slide) return false;

        index = typeof index === 'number' ? index : this.slides.length;
        var insertionIndex = Math.max(0, Math.min(index + (before ? 0 : 1), this.slides.length));
        this.originalSlideState.set(slide, rememberSlide(slide));
        this.slides.splice(insertionIndex, 0, slide);

        var nextSlide = this.slides[insertionIndex + 1];
        var originalIndex = nextSlide ? this.originalChildren.indexOf(nextSlide) : this.originalChildren.length;
        this.originalChildren.splice(originalIndex < 0 ? this.originalChildren.length : originalIndex, 0, slide);
        if (this._unfiltered) {
            var unfilteredIndex = nextSlide ? this._unfiltered.indexOf(nextSlide) : this._unfiltered.length;
            this._unfiltered.splice(unfilteredIndex < 0 ? this._unfiltered.length : unfilteredIndex, 0, slide);
        }
        this._rebuild();
        return this;
    };
    Slick.prototype.removeSlide = Slick.prototype.slickRemove = function (index, before, removeAll) {
        var removed;
        if (removeAll) {
            removed = this._unfiltered ? this._unfiltered.slice() : this.slides.slice();
            this.slides = [];
            this._unfiltered = null;
        } else {
            if (typeof index === 'boolean') {
                before = index;
                index = before ? 0 : this.slides.length - 1;
            } else if (before) {
                index--;
            }
            if (index < 0 || index >= this.slides.length) return false;
            removed = [this.slides[index]];
            this.slides.splice(index, 1);
            if (this._unfiltered) {
                this._unfiltered = this._unfiltered.filter(function (slide) {
                    return slide !== removed[0];
                });
            }
        }

        var removedSlides = new Set(removed);
        this.originalChildren = this.originalChildren.filter(function (slide) {
            return !removedSlides.has(slide);
        });
        removed.forEach(function (slide) { this.originalSlideState.delete(slide); }, this);
        this.currentSlide = Math.min(this.currentSlide, Math.max(0, this.slides.length - 1));
        this._rebuild();
        return this;
    };
    Slick.prototype._rebuild = function (silent) {
        this._removeListeners(this.generated);
        this.generated.forEach(function (node) { if (node.parentNode) node.remove(); });
        this.generated = [];
        this.slideCount = this.slides.length;
        this.dots = this.prevArrow = this.nextArrow = null;
        this._buildClones();
        this._buildControls();
        this._dimensions();
        this._position(false);
        this._classes();
        if (!silent) emit(this.element, 'reInit', {slick:this});
    };
    Slick.prototype.filterSlides = Slick.prototype.slickFilter = function (filter) {
        if(!this._unfiltered)this._unfiltered=this.slides.slice();
        this.slides=this._unfiltered.filter(function(s,i){return typeof filter==='function'?filter.call(s,i,s):s.matches(filter);});
        this.currentSlide=0;this._rebuild();return this;
    };
    Slick.prototype.unfilterSlides = Slick.prototype.slickUnfilter = function () {
        if(this._unfiltered){this.slides=this._unfiltered;this._unfiltered=null;this.currentSlide=0;this._rebuild();}return this;
    };
    Slick.prototype.unslick = function (breakpoint) { emit(this.element,'unslick',{slick:this,breakpoint:breakpoint});return this.destroy(); };
    Slick.prototype.destroy = function () {
        if(this.unslicked)return this;clearInterval(this._timer);clearTimeout(this._transitionTimer);clearTimeout(this._resizeTimer);
        this._changePending = false;
        this._removeListeners();
        if(this._observer)this._observer.disconnect();this.generated.forEach(function(n){if(n.parentNode)n.remove();});
        if(this.list&&this.list.parentNode)this.list.remove();
        this._tabIndexState.forEach(function (tabIndex, node) {
            if (tabIndex === null) node.removeAttribute('tabindex');
            else node.setAttribute('tabindex', tabIndex);
        });
        this.originalChildren.forEach(function (slide) {
            var state = this.originalSlideState.get(slide);
            slideAttributes.forEach(function (attribute) {
                restoreAttribute(slide, attribute, state[attribute]);
            });
            this.element.appendChild(slide);
        }, this);
        restoreAttribute(this.element, 'class', this.originalClass);
        restoreAttribute(this.element, 'style', this.originalStyle);
        restoreAttribute(this.element, 'dir', this.originalDir);
        this.unslicked=true;if(this.element.slick===this)delete this.element.slick;emit(this.element,'destroy',{slick:this});return this;
    };
    Slick.init = function (selector, options) {
        return Array.from(document.querySelectorAll(selector), function (element) {
            return new Slick(element, options);
        });
    };
    return Slick;
}));
