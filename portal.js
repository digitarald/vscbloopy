(() => {
  "use strict";

  const stage = document.querySelector(".hero-stage");
  const pet = document.querySelector("#portalPet");
  const eyes = [...pet.querySelectorAll(".pet-eye")];
  let dragging = false;
  let pointerId = null;
  let petPoint = null;

  const pointInStage = event => {
    const rect = stage.getBoundingClientRect();
    const halfW = pet.offsetWidth / 2;
    const halfH = pet.offsetHeight / 2;
    return {
      x: Math.max(halfW + 12, Math.min(rect.width - halfW - 12, event.clientX - rect.left)),
      y: Math.max(halfH + 34, Math.min(rect.height - halfH - 12, event.clientY - rect.top))
    };
  };

  const movePet = point => {
    petPoint = point;
    pet.style.setProperty("--x", `${Math.round(point.x)}px`);
    pet.style.setProperty("--y", `${Math.round(point.y)}px`);
  };

  const lookAt = point => {
    if (!petPoint) return;
    const dx = Math.sign(point.x - petPoint.x);
    const dy = Math.sign(point.y - petPoint.y);
    eyes.forEach(eye => {
      eye.style.setProperty("--gx", `${dx * 3}px`);
      eye.style.setProperty("--gy", `${dy * 3}px`);
    });
  };

  pet.addEventListener("pointerdown", event => {
    dragging = true;
    pointerId = event.pointerId;
    pet.setPointerCapture(pointerId);
    pet.classList.add("dragging");
    stage.classList.add("dragging");
    movePet(pointInStage(event));
  });

  pet.addEventListener("pointermove", event => {
    if (!dragging || event.pointerId !== pointerId) return;
    movePet(pointInStage(event));
  });

  const release = event => {
    if (!dragging || event.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    pet.classList.remove("dragging");
    stage.classList.remove("dragging");
  };
  pet.addEventListener("pointerup", release);
  pet.addEventListener("pointercancel", release);

  stage.addEventListener("pointermove", event => {
    if (!dragging) lookAt(pointInStage(event));
  });

  const reset = () => {
    const rect = stage.getBoundingClientRect();
    movePet({ x: rect.width * .5, y: rect.height * .49 });
  };
  addEventListener("resize", reset);
  reset();
})();
