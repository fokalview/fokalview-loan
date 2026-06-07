const defaults = {
  currentDebt: 126000,
  futureDebt: 30000,
  interestRate: 6.5,
  salary: 75000,
  monthlyPayment: 1500,
};

const ids = ["current-debt", "future-debt", "interest-rate", "salary", "monthly-payment"];
const fields = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));
const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

function calculatePayoff(principal, annualRate, payment) {
  if (principal <= 0) return { months: 0, interest: 0, points: [{ month: 0, balance: 0 }] };

  const monthlyRate = annualRate / 100 / 12;
  if (monthlyRate > 0 && payment <= principal * monthlyRate) return null;

  let balance = principal;
  let interest = 0;
  let month = 0;
  const points = [{ month: 0, balance }];

  while (balance > 0.01 && month < 600) {
    const charge = balance * monthlyRate;
    const principalPaid = Math.min(balance, payment - charge);
    if (principalPaid <= 0) return null;
    balance -= principalPaid;
    interest += charge;
    month += 1;
    if (month % 12 === 0 || balance <= 0.01) points.push({ month, balance: Math.max(0, balance) });
  }

  return month >= 600 ? null : { months: month, interest, points };
}

function formatDuration(months) {
  if (months === 0) return "Debt-free";
  const years = Math.floor(months / 12);
  const remainder = months % 12;
  if (!years) return `${remainder} mo`;
  return remainder ? `${years} yr ${remainder} mo` : `${years} years`;
}

function payoffDate(months) {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function currentValues() {
  return {
    currentDebt: Number(fields["current-debt"].value),
    futureDebt: Number(fields["future-debt"].value),
    interestRate: Number(fields["interest-rate"].value),
    salary: Number(fields.salary.value),
    monthlyPayment: Number(fields["monthly-payment"].value),
  };
}

function updateRangeFill(input) {
  const progress = ((input.value - input.min) / (input.max - input.min)) * 100;
  input.style.setProperty("--range-progress", `${progress}%`);
}

function drawChart(points) {
  const canvas = document.getElementById("balance-chart");
  const rect = canvas.parentElement.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = rect.width * ratio;
  canvas.height = rect.height * ratio;
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);

  const width = rect.width;
  const height = rect.height;
  const pad = { top: 18, right: 18, bottom: 30, left: 58 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const maxBalance = Math.max(...points.map((point) => point.balance), 1);
  const maxMonth = Math.max(...points.map((point) => point.month), 12);

  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(13, 59, 46, 0.1)";
  ctx.fillStyle = "#718078";
  ctx.font = "11px system-ui";
  ctx.textAlign = "right";

  for (let i = 0; i <= 4; i += 1) {
    const y = pad.top + (plotHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(width - pad.right, y);
    ctx.stroke();
    const value = maxBalance - (maxBalance / 4) * i;
    ctx.fillText(`$${Math.round(value / 1000)}k`, pad.left - 10, y + 4);
  }

  ctx.textAlign = "center";
  ctx.fillText("Today", pad.left, height - 8);
  ctx.fillText(`${Math.ceil(maxMonth / 12)} years`, width - pad.right, height - 8);

  const coords = points.map((point) => ({
    x: pad.left + (point.month / maxMonth) * plotWidth,
    y: pad.top + (point.balance / maxBalance) * -plotHeight + plotHeight,
  }));

  const gradient = ctx.createLinearGradient(0, pad.top, 0, height - pad.bottom);
  gradient.addColorStop(0, "rgba(81, 194, 137, 0.3)");
  gradient.addColorStop(1, "rgba(81, 194, 137, 0.02)");
  ctx.beginPath();
  coords.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
  ctx.lineTo(coords.at(-1).x, height - pad.bottom);
  ctx.lineTo(coords[0].x, height - pad.bottom);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  coords.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
  ctx.strokeStyle = "#42af79";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function render() {
  const values = currentValues();
  const total = values.currentDebt + values.futureDebt;
  const result = calculatePayoff(total, values.interestRate, values.monthlyPayment);
  const comparison = calculatePayoff(total, values.interestRate, values.monthlyPayment + 250);
  const suggested = Math.round((values.salary * 0.1) / 12 / 25) * 25;

  document.getElementById("current-debt-output").textContent = currency.format(values.currentDebt);
  document.getElementById("future-debt-output").textContent = currency.format(values.futureDebt);
  document.getElementById("interest-rate-output").textContent = `${values.interestRate.toFixed(1)}%`;
  document.getElementById("salary-output").textContent = currency.format(values.salary);
  document.getElementById("monthly-payment-output").textContent = currency.format(values.monthlyPayment);
  document.getElementById("suggested-payment").textContent = currency.format(suggested);
  document.getElementById("total-loan").textContent = currency.format(total);

  ids.forEach((id) => updateRangeFill(fields[id]));
  const warning = document.getElementById("warning");

  if (!result) {
    warning.hidden = false;
    document.getElementById("payoff-time").textContent = "No payoff";
    document.getElementById("payoff-date").textContent = "Payment is too low";
    document.getElementById("total-interest").textContent = "Growing";
    document.getElementById("hero-years").textContent = "—";
    document.getElementById("hero-date").textContent = "Increase payment";
    document.getElementById("hero-savings").textContent = "—";
    document.getElementById("time-saved").textContent = "—";
    document.getElementById("interest-saved").textContent = "—";
    drawChart([{ month: 0, balance: total }, { month: 12, balance: total * 1.05 }]);
    return;
  }

  warning.hidden = true;
  document.getElementById("payoff-time").textContent = formatDuration(result.months);
  document.getElementById("payoff-date").textContent = `Estimated payoff: ${payoffDate(result.months)}`;
  document.getElementById("total-interest").textContent = currency.format(result.interest);
  document.getElementById("hero-years").textContent = (result.months / 12).toFixed(1);
  document.getElementById("hero-date").textContent = payoffDate(result.months);

  if (comparison) {
    const monthsSaved = Math.max(0, result.months - comparison.months);
    const interestSaved = Math.max(0, result.interest - comparison.interest);
    document.getElementById("hero-savings").textContent = currency.format(interestSaved);
    document.getElementById("time-saved").textContent = formatDuration(monthsSaved);
    document.getElementById("interest-saved").textContent = currency.format(interestSaved);
    document.getElementById("comparison-copy").textContent =
      `Paying ${currency.format(values.monthlyPayment + 250)} each month could move your payoff to ${payoffDate(comparison.months)}.`;
  }

  drawChart(result.points);
}

ids.forEach((id) => fields[id].addEventListener("input", render));
document.getElementById("suggested-button").addEventListener("click", () => {
  fields["monthly-payment"].value = Math.min(
    Number(fields["monthly-payment"].max),
    Math.round((Number(fields.salary.value) * 0.1) / 12 / 25) * 25,
  );
  render();
});
document.getElementById("reset-button").addEventListener("click", () => {
  fields["current-debt"].value = defaults.currentDebt;
  fields["future-debt"].value = defaults.futureDebt;
  fields["interest-rate"].value = defaults.interestRate;
  fields.salary.value = defaults.salary;
  fields["monthly-payment"].value = defaults.monthlyPayment;
  render();
});

let resizeTimer;
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(render, 120);
});

render();
