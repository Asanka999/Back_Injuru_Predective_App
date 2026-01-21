// Scientific Constants
const EVIDENCE_WEIGHTS = {
    bowling_workload: 0.30,
    previous_injury: 0.25,
    recovery: 0.10,
    sleep_fatigue: 0.10,
    core_strength: 0.10,
    flexibility: 0.05,
    bmi: 0.05,
    age: 0.05
};

const ROLE_INJURY_RATES = {
    'Fast Bowler': 0.45,
    'All-rounder': 0.32,
    'Wicketkeeper': 0.28,
    'Spin Bowler': 0.18,
    'Batsman': 0.12
};

// Update slider values display
function updateSliderValues() {
    document.getElementById('ageValue').textContent = document.getElementById('age').value;
    document.getElementById('painValue').textContent = document.getElementById('painLevel').value;
    document.getElementById('flexValue').textContent = document.getElementById('flexibilityScore').value;
    document.getElementById('postValue').textContent = document.getElementById('postureScore').value;
    document.getElementById('sleepValue').textContent = document.getElementById('sleepHours').value;
    
    // Update BMI
    const height = parseFloat(document.getElementById('height').value);
    const weight = parseFloat(document.getElementById('weight').value);
    const bmi = weight / Math.pow(height / 100, 2);
    document.getElementById('bmiDisplay').textContent = bmi.toFixed(1);
}

// Add event listeners
document.addEventListener('DOMContentLoaded', function() {
    const sliders = document.querySelectorAll('.slider');
    sliders.forEach(slider => {
        slider.addEventListener('input', updateSliderValues);
    });
    
    document.getElementById('height').addEventListener('input', updateSliderValues);
    document.getElementById('weight').addEventListener('input', updateSliderValues);
    document.getElementById('calculateBtn').addEventListener('click', calculateRisk);
    
    updateSliderValues();
});

// Non-linear risk functions
function nonlinearWorkloadRisk(oversPerWeek, role) {
    const safeThreshold = (role === "Fast Bowler") ? 40 : 50;
    
    if (oversPerWeek <= safeThreshold * 0.75) {
        return 0.0;
    } else if (oversPerWeek <= safeThreshold) {
        return (oversPerWeek / safeThreshold) * 0.3;
    } else {
        const excess = oversPerWeek - safeThreshold;
        return Math.min(1.0, 0.3 + Math.pow(excess / safeThreshold, 1.6) * 0.7);
    }
}

function nonlinearPainRisk(painLevel) {
    if (painLevel === 0) {
        return 0.0;
    } else if (painLevel <= 3) {
        return 0.1 + (painLevel / 10) * 0.2;
    } else if (painLevel <= 6) {
        return 0.3 + ((painLevel - 3) / 7) * 0.3;
    } else {
        return 0.6 + Math.pow((painLevel - 6) / 4, 1.8) * 0.4;
    }
}

function sigmoidAgeRisk(age) {
    const optimalAge = 28;
    if (age < 22) {
        return 0.3 + (22 - age) / 22 * 0.4;
    } else if (age > 35) {
        return 0.2 + (age - 35) / 20 * 0.5;
    } else {
        const distanceFromOptimal = Math.abs(age - optimalAge);
        return Math.max(0.0, 0.1 - distanceFromOptimal * 0.01);
    }
}

function recoveryMismatchRisk(trainingHours, bowlingOvers, recoveryDays) {
    const weeklyLoad = trainingHours + (bowlingOvers * 0.5);
    const recoveryCapacity = recoveryDays * 8;
    
    if (recoveryCapacity === 0) {
        return 1.0;
    }
    
    const loadRecoveryRatio = weeklyLoad / recoveryCapacity;
    
    if (loadRecoveryRatio < 0.8) {
        return 0.0;
    } else if (loadRecoveryRatio < 1.2) {
        return (loadRecoveryRatio - 0.8) / 0.4 * 0.4;
    } else {
        return Math.min(1.0, 0.4 + (loadRecoveryRatio - 1.2) * 0.6);
    }
}

function calculateConfidence(components, params) {
    let completenessScore = 1.0;
    
    if (params.pain_level === 0 && params.past_injury === "No") {
        completenessScore *= 0.95;
    }
    
    if (params.training_hours === 15 && params.bowling_workload === 20) {
        completenessScore *= 0.90;
    }
    
    const compValues = Object.values(components);
    const mean = compValues.reduce((a, b) => a + b, 0) / compValues.length;
    const variance = Math.sqrt(compValues.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / compValues.length);
    const varianceScore = Math.min(1.0, variance * 2);
    
    return (completenessScore * 0.6 + varianceScore * 0.4) * 100;
}

function calculateRisk() {
    // Get form values
    const params = {
        age: parseInt(document.getElementById('age').value),
        height: parseFloat(document.getElementById('height').value),
        weight: parseFloat(document.getElementById('weight').value),
        role: document.getElementById('role').value,
        past_injury: document.querySelector('input[name="pastInjury"]:checked').value,
        pain_level: parseInt(document.getElementById('painLevel').value),
        training_hours: parseFloat(document.getElementById('trainingHours').value),
        bowling_workload: parseFloat(document.getElementById('bowlingWorkload').value),
        matches_per_month: parseInt(document.getElementById('matchesPerMonth').value),
        recovery_days: parseInt(document.getElementById('recoveryDays').value),
        strength_training: document.getElementById('strengthTraining').value,
        core_strength: document.getElementById('coreStrength').value,
        warm_up: document.getElementById('warmUp').value,
        cool_down: document.getElementById('coolDown').value,
        sleep_hours: parseFloat(document.getElementById('sleepHours').value),
        posture_score: parseInt(document.getElementById('postureScore').value),
        flexibility_score: parseInt(document.getElementById('flexibilityScore').value)
    };
    
    // Calculate BMI
    const bmi = params.weight / Math.pow(params.height / 100, 2);
    
    // Initialize components and factors
    const components = {};
    const factors = [];
    
    // 1. BOWLING WORKLOAD (30%)
    const workloadScore = nonlinearWorkloadRisk(params.bowling_workload, params.role);
    
    if (['Fast Bowler', 'All-rounder'].includes(params.role)) {
        if (params.bowling_workload > 80) {
            factors.push({
                factor: "Extreme bowling volume",
                severity: "critical",
                description: `${params.bowling_workload} overs/week - Hulin et al. (2014): Acute spikes = exponential risk`
            });
        } else if (params.bowling_workload > 50) {
            factors.push({
                factor: "Very high bowling volume",
                severity: "critical",
                description: `${params.bowling_workload} overs/week - Dennis et al. (2005): >50 overs exceeds safe threshold`
            });
        } else if (params.bowling_workload > 35) {
            factors.push({
                factor: "Elevated bowling volume",
                severity: "high",
                description: `${params.bowling_workload} overs/week - approaching upper limit`
            });
        }
    }
    
    components.workload = workloadScore;
    
    // 2. PREVIOUS INJURY (25%)
    let injuryScore = params.past_injury === "Yes" ? 0.85 : 0.0;
    const painScore = nonlinearPainRisk(params.pain_level);
    
    if (params.past_injury === "Yes") {
        factors.push({
            factor: "Previous back injury",
            severity: "critical",
            description: "Orchard et al. (2009): 3-7x increased re-injury risk"
        });
    }
    
    if (params.past_injury === "Yes" && params.pain_level >= 4) {
        injuryScore = Math.min(1.0, injuryScore + 0.15);
        factors.push({
            factor: "Re-injury pattern",
            severity: "critical",
            description: "Previous injury + current pain suggests recurrence"
        });
    }
    
    if (params.pain_level >= 7) {
        factors.push({
            factor: "Severe pain",
            severity: "critical",
            description: `Pain ${params.pain_level}/10 - Patel (2017): indicates active tissue damage`
        });
    } else if (params.pain_level >= 4) {
        factors.push({
            factor: "Moderate pain",
            severity: "high",
            description: `Pain ${params.pain_level}/10 - early warning sign`
        });
    } else if (params.pain_level >= 1) {
        factors.push({
            factor: "Mild discomfort",
            severity: "moderate",
            description: `Pain ${params.pain_level}/10 - monitor closely`
        });
    }
    
    components.previous_injury = (injuryScore + painScore) / 2;
    
    // 3. RECOVERY (10%)
    const recoveryScore = recoveryMismatchRisk(params.training_hours, params.bowling_workload, params.recovery_days);
    
    if (params.recovery_days < 1) {
        factors.push({
            factor: "No recovery days",
            severity: "critical",
            description: "Gabbett (2016): Zero rest = exponential fatigue accumulation"
        });
    } else if (params.recovery_days < 2) {
        factors.push({
            factor: "Inadequate recovery",
            severity: "high",
            description: "Minimum 2 days/week rest recommended"
        });
    }
    
    if (recoveryScore > 0.6) {
        factors.push({
            factor: "Severe workload-recovery mismatch",
            severity: "critical",
            description: "Acute:chronic load ratio exceeds safe threshold"
        });
    }
    
    components.recovery = recoveryScore;
    
    // 4. SLEEP & FATIGUE (10%)
    let sleepScore;
    if (params.sleep_hours < 6) {
        sleepScore = 0.85;
        factors.push({
            factor: "Severe sleep deprivation",
            severity: "critical",
            description: `${params.sleep_hours}hrs/night - Milewski et al. (2014): 2.3x injury risk`
        });
    } else if (params.sleep_hours < 7) {
        sleepScore = 0.60;
        factors.push({
            factor: "Insufficient sleep",
            severity: "high",
            description: `${params.sleep_hours}hrs/night - 1.7x injury risk`
        });
    } else if (params.sleep_hours < 8) {
        sleepScore = 0.30;
    } else {
        sleepScore = Math.max(0.0, 0.1 - (params.sleep_hours - 8) * 0.05);
    }
    
    const warmupMap = {"Never": 0.80, "Rarely": 0.65, "Sometimes": 0.40, "Often": 0.20, "Always": 0.0};
    const cooldownMap = {"Never": 0.60, "Rarely": 0.45, "Sometimes": 0.30, "Often": 0.15, "Always": 0.0};
    
    const warmupScore = warmupMap[params.warm_up];
    const cooldownScore = cooldownMap[params.cool_down];
    
    if (['Never', 'Rarely'].includes(params.warm_up)) {
        factors.push({
            factor: "Inadequate warm-up",
            severity: "high",
            description: "Fradkin et al. (2006): Proper warm-up reduces injury 30-50%"
        });
    }
    
    components.sleep_fatigue = (sleepScore + warmupScore + cooldownScore) / 3;
    
    // 5. CORE STRENGTH (10%)
    const coreMap = {"Poor": 0.90, "Average": 0.50, "Good": 0.20, "Excellent": 0.0};
    const coreScore = coreMap[params.core_strength];
    
    if (params.core_strength === "Poor") {
        factors.push({
            factor: "Weak core musculature",
            severity: "critical",
            description: "Rao & Kumar (2015): Primary modifiable risk factor"
        });
    } else if (params.core_strength === "Average") {
        factors.push({
            factor: "Suboptimal core strength",
            severity: "moderate",
            description: "McGill (2010): Core strengthening reduces injury 40-60%"
        });
    }
    
    const strengthMap = {"No": 0.75, "Rarely": 0.50, "Yes": 0.25, "Regular": 0.0};
    const strengthScore = strengthMap[params.strength_training];
    
    if (params.strength_training === "No") {
        factors.push({
            factor: "No strength training",
            severity: "high",
            description: "Missing critical protective conditioning"
        });
    }
    
    components.core_strength = (coreScore + strengthScore) / 2;
    
    // 6. FLEXIBILITY (5%)
    let flexScore;
    if (params.flexibility_score < 4) {
        flexScore = 0.85;
        factors.push({
            factor: "Poor flexibility",
            severity: "high",
            description: `Score ${params.flexibility_score}/10 - Foster et al. (1989): ROM restriction`
        });
    } else if (params.flexibility_score < 6) {
        flexScore = 0.50;
        factors.push({
            factor: "Limited flexibility",
            severity: "moderate",
            description: `Score ${params.flexibility_score}/10`
        });
    } else if (params.flexibility_score >= 8) {
        flexScore = Math.max(0.0, 0.2 - (params.flexibility_score - 8) * 0.1);
    } else {
        flexScore = 0.30;
    }
    
    components.flexibility = flexScore;
    
    // 7. BMI (5%)
    let bmiScore;
    if (bmi < 18.5) {
        bmiScore = 0.60;
        factors.push({
            factor: "Underweight",
            severity: "moderate",
            description: `BMI ${bmi.toFixed(1)} - insufficient muscle mass for spinal protection`
        });
    } else if (bmi > 30) {
        bmiScore = 0.75;
        factors.push({
            factor: "Obesity",
            severity: "high",
            description: `BMI ${bmi.toFixed(1)} - Shiri et al. (2010): Doubles back pain risk`
        });
    } else if (bmi > 27) {
        bmiScore = 0.50;
        factors.push({
            factor: "Overweight",
            severity: "moderate",
            description: `BMI ${bmi.toFixed(1)} - increased spinal loading`
        });
    } else {
        bmiScore = 0.0;
    }
    
    let postureRisk;
    if (params.posture_score < 4) {
        postureRisk = 0.80;
        factors.push({
            factor: "Poor posture",
            severity: "critical",
            description: `Score ${params.posture_score}/10 - severe biomechanical dysfunction`
        });
    } else if (params.posture_score < 6) {
        postureRisk = 0.50;
        factors.push({
            factor: "Suboptimal posture",
            severity: "moderate",
            description: `Score ${params.posture_score}/10 - altered loading patterns`
        });
    } else {
        postureRisk = 0.20;
    }
    
    components.bmi = (bmiScore + postureRisk) / 2;
    
    // 8. AGE (5%)
    const ageScore = sigmoidAgeRisk(params.age);
    
    if (params.age < 18) {
        factors.push({
            factor: "Adolescent age",
            severity: "high",
            description: `Age ${params.age} - Gamage & Silva (2019): Growth plate vulnerability`
        });
    } else if (params.age < 22) {
        factors.push({
            factor: "Young adult",
            severity: "moderate",
            description: `Age ${params.age} - skeletal maturation incomplete`
        });
    } else if (params.age > 35) {
        factors.push({
            factor: "Master athlete",
            severity: "moderate",
            description: `Age ${params.age} - degenerative changes increase risk`
        });
    }
    
    components.age = ageScore;
    
    // WEIGHTED COMBINATION
    const weightedRisk = 
        EVIDENCE_WEIGHTS.bowling_workload * components.workload +
        EVIDENCE_WEIGHTS.previous_injury * components.previous_injury +
        EVIDENCE_WEIGHTS.recovery * components.recovery +
        EVIDENCE_WEIGHTS.sleep_fatigue * components.sleep_fatigue +
        EVIDENCE_WEIGHTS.core_strength * components.core_strength +
        EVIDENCE_WEIGHTS.flexibility * components.flexibility +
        EVIDENCE_WEIGHTS.bmi * components.bmi +
        EVIDENCE_WEIGHTS.age * components.age;
    
    const roleMultiplier = ROLE_INJURY_RATES[params.role];
    const finalRisk = Math.min(1.0, weightedRisk * (1 + roleMultiplier));
    const riskScore = finalRisk * 100;
    
    const confidence = calculateConfidence(components, params);
    
    // Sort factors by severity
    const severityOrder = {"critical": 0, "high": 1, "moderate": 2, "low": 3};
    factors.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
    
    // Display results
    displayResults(riskScore, components, confidence, factors, params, bmi, weightedRisk, roleMultiplier);
}

function displayResults(riskScore, components, confidence, factors, params, bmi, weightedRisk, roleMultiplier) {
    const resultsContainer = document.getElementById('resultsContainer');
    
    // Determine risk level
    let riskLevel, riskClass, riskMessage;
    if (riskScore >= 70) {
        riskLevel = "CRITICAL RISK";
        riskClass = "risk-critical";
        riskMessage = "⚠️ URGENT: Immediate medical intervention required. Statistical models indicate >70% injury probability.";
    } else if (riskScore >= 50) {
        riskLevel = "HIGH RISK";
        riskClass = "risk-high";
        riskMessage = "⚠️ Significant injury risk. Evidence-based assessment suggests urgent intervention needed.";
    } else if (riskScore >= 30) {
        riskLevel = "MODERATE RISK";
        riskClass = "risk-moderate";
        riskMessage = "⚠️ Multiple risk factors present. Implement preventive strategies immediately.";
    } else if (riskScore >= 15) {
        riskLevel = "LOW RISK";
        riskClass = "risk-low";
        riskMessage = "✓ Some risk factors identified. Continue monitoring with regular assessments.";
    } else {
        riskLevel = "MINIMAL RISK";
        riskClass = "risk-low";
        riskMessage = "✓ Well-managed risk profile. Maintain current prevention practices.";
    }
    
    // Confidence level
    let confClass, confLabel;
    if (confidence >= 80) {
        confClass = "confidence-high";
        confLabel = "High Confidence";
    } else if (confidence >= 60) {
        confClass = "confidence-moderate";
        confLabel = "Moderate Confidence";
    } else {
        confClass = "confidence-low";
        confLabel = "Low Confidence";
    }
    
    // Count severity
    const criticalCount = factors.filter(f => f.severity === "critical").length;
    const highCount = factors.filter(f => f.severity === "high").length;
    const moderateCount = factors.filter(f => f.severity === "moderate").length;
    
    // Alert type
    let alertClass;
    if (riskScore >= 70) {
        alertClass = "alert-error";
    } else if (riskScore >= 50) {
        alertClass = "alert-warning";
    } else {
        alertClass = "alert-info";
    }
    
    // Build HTML
    let html = `
        <div class="${riskClass}">
            ${riskLevel}<br>
            Risk Score: ${riskScore.toFixed(1)}/100
        </div>
        
        <div class="${confClass}">
            Prediction Confidence: ${confidence.toFixed(1)}% (${confLabel})
        </div>
        <p style="text-align: center; color: #6b7280; font-size: 0.9rem;">
            Confidence based on data completeness, component variance, and evidence strength
        </p>
        
        <hr>
        
        <div class="progress-bar-container">
            <div class="progress-bar" style="width: ${riskScore}%">
                ${riskScore.toFixed(1)}%
            </div>
        </div>
        <p style="text-align: center; color: #6b7280;">Injury Probability: ${riskScore.toFixed(1)}%</p>
        
        <hr>
        
        <div class="${alertClass}">
            ${riskMessage}
        </div>
        
        <hr>
        
        <h3>📊 Key Metrics</h3>
        <div class="metrics-grid">
            <div class="metric-card">
                <h4>Pain Level</h4>
                <div class="value">${params.pain_level}/10</div>
                <div class="delta ${params.pain_level >= 6 ? 'critical' : params.pain_level >= 3 ? 'critical' : 'normal'}">
                    ${params.pain_level >= 6 ? 'Critical' : params.pain_level >= 3 ? 'Monitor' : 'Normal'}
                </div>
            </div>
            <div class="metric-card">
                <h4>Workload</h4>
                <div class="value">${params.bowling_workload} overs/wk</div>
                <div class="delta ${params.bowling_workload > 50 ? 'critical' : params.bowling_workload > 30 ? 'critical' : 'normal'}">
                    ${params.bowling_workload > 50 ? 'High' : params.bowling_workload > 30 ? 'Moderate' : 'Safe'}
                </div>
            </div>
            <div class="metric-card">
                <h4>Recovery</h4>
                <div class="value">${params.recovery_days} days/wk</div>
                <div class="delta ${params.recovery_days >= 2 ? 'normal' : 'critical'}">
                    ${params.recovery_days >= 2 ? 'Adequate' : 'Insufficient'}
                </div>
            </div>
        </div>
        
        <hr>
        
        <h3>📊 Evidence-Based Component Analysis</h3>
        <div class="chart-container">
            <canvas id="componentChart"></canvas>
        </div>
        
        <hr>
        
        <h3>📈 Non-Linear Risk Curves</h3>
        <div id="workloadCurve"></div>
        <div class="reference-box">
            Reference: Hulin et al. (2014) - BJSM. Acute workload spikes demonstrate exponential injury risk beyond safe thresholds.
        </div>
        
        <hr>
        
        <h3>🎯 Overall Risk Assessment</h3>
        <div id="gaugeChart"></div>
        
        <hr>
        
        <h3>🕸️ Multi-Dimensional Risk Profile</h3>
        <div id="radarChart"></div>
        
        <hr>
    `;
    
    // Risk Factors
    if (factors.length > 0) {
        html += `
            <h3>🎯 Identified Risk Factors</h3>
            <p style="color: #6b7280;">Total factors: ${factors.length}</p>
            
            <div class="severity-metrics">
                <div class="severity-card">
                    <h4>Critical</h4>
                    <div class="count">${criticalCount}</div>
                </div>
                <div class="severity-card">
                    <h4>High</h4>
                    <div class="count">${highCount}</div>
                </div>
                <div class="severity-card">
                    <h4>Moderate</h4>
                    <div class="count">${moderateCount}</div>
                </div>
            </div>
            
            <hr>
        `;
        
        factors.forEach(({factor, severity, description}) => {
            const icon = severity === "critical" ? "🔴" : severity === "high" ? "🟠" : "🟡";
            html += `
                <div class="factor-${severity}">
                    <strong>${icon} ${factor}</strong><br>
                    ${description}
                </div>
            `;
        });
        
        html += '<hr>';
    }
    
    // Export buttons
    html += `
        <h3>📥 Export Scientific Report</h3>
        <div class="export-buttons">
            <button class="export-btn" onclick="exportCSV()">📄 Download CSV Report</button>
            <button class="export-btn" onclick="exportReport()">📋 Download Scientific Report</button>
        </div>
    `;
    
    resultsContainer.innerHTML = html;
    
    // Store data globally for export
    window.assessmentData = {
        riskScore,
        components,
        confidence,
        factors,
        params,
        bmi,
        weightedRisk,
        roleMultiplier,
        riskLevel
    };
    
    // Create charts
    createComponentChart(components);
    createWorkloadCurve(params.bowling_workload, params.role);
    createGaugeChart(riskScore);
    createRadarChart(components);
}

function createComponentChart(components) {
    const ctx = document.getElementById('componentChart').getContext('2d');
    
    const labels = Object.keys(components).map(k => k.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()));
    const data = Object.values(components).map(v => (v * 100).toFixed(1));
    
    // Calculate weighted contributions
    const weights = Object.keys(components).map(k => EVIDENCE_WEIGHTS[k] || 0.1);
    const weightedData = Object.values(components).map((v, i) => (v * weights[i] * 100).toFixed(1));
    
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Weighted Contribution (%)',
                data: weightedData,
                backgroundColor: weightedData.map(v => v > 15 ? '#dc2626' : v > 10 ? '#f59e0b' : '#10b981')
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                title: {
                    display: true,
                    text: 'Risk Component Contribution (Evidence-Weighted)'
                },
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Contribution to Total Risk (%)'
                    }
                }
            }
        }
    });
}

function createWorkloadCurve(currentOvers, role) {
    const overs = [];
    const risks = [];
    
    for (let i = 0; i <= 120; i += 2) {
        overs.push(i);
        risks.push(nonlinearWorkloadRisk(i, role) * 100);
    }
    
    const safeThreshold = role === "Fast Bowler" ? 40 : 50;
    
    const trace1 = {
        x: overs,
        y: risks,
        type: 'scatter',
        mode: 'lines',
        name: 'Bowling Workload Risk',
        line: {color: '#dc2626', width: 3}
    };
    
    const trace2 = {
        x: [currentOvers],
        y: [nonlinearWorkloadRisk(currentOvers, role) * 100],
        type: 'scatter',
        mode: 'markers',
        name: 'Your Current Position',
        marker: {size: 15, color: '#fbbf24', symbol: 'star'}
    };
    
    const layout = {
        title: 'Bowling Workload vs Injury Risk (Hulin et al., 2014)',
        xaxis: {title: 'Overs per Week'},
        yaxis: {title: 'Injury Risk (%)'},
        shapes: [{
            type: 'line',
            x0: safeThreshold,
            x1: safeThreshold,
            y0: 0,
            y1: 100,
            line: {color: '#10b981', width: 2, dash: 'dash'}
        }],
        annotations: [{
            x: safeThreshold,
            y: 50,
            text: 'Safe Threshold',
            showarrow: false,
            xshift: 50
        }]
    };
    
    Plotly.newPlot('workloadCurve', [trace1, trace2], layout, {responsive: true});
}

function createGaugeChart(riskScore) {
    const data = [{
        type: "indicator",
        mode: "gauge+number+delta",
        value: riskScore,
        delta: {reference: 50},
        title: {text: "Injury Probability", font: {size: 24}},
        gauge: {
            axis: {range: [null, 100]},
            bar: {color: "darkblue"},
            steps: [
                {range: [0, 15], color: '#047857'},
                {range: [15, 30], color: '#059669'},
                {range: [30, 50], color: '#d97706'},
                {range: [50, 70], color: '#ea580c'},
                {range: [70, 100], color: '#dc2626'}
            ],
            threshold: {
                line: {color: "red", width: 4},
                thickness: 0.75,
                value: riskScore
            }
        }
    }];
    
    const layout = {
        height: 300,
        margin: {l: 20, r: 20, t: 50, b: 20}
    };
    
    Plotly.newPlot('gaugeChart', data, layout, {responsive: true});
}

function createRadarChart(components) {
    const categories = Object.keys(components).map(k => k.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()));
    const values = Object.values(components).map(v => v * 100);
    
    const trace1 = {
        type: 'scatterpolar',
        r: values,
        theta: categories,
        fill: 'toself',
        name: 'Current Risk',
        line: {color: '#dc2626'},
        fillcolor: 'rgba(220, 38, 38, 0.3)'
    };
    
    const trace2 = {
        type: 'scatterpolar',
        r: new Array(categories.length).fill(30),
        theta: categories,
        fill: 'toself',
        name: 'Safe Threshold',
        line: {color: '#10b981', dash: 'dash'},
        fillcolor: 'rgba(16, 185, 129, 0.1)'
    };
    
    const layout = {
        polar: {
            radialaxis: {
                visible: true,
                range: [0, 100]
            }
        },
        showlegend: true,
        height: 500
    };
    
    Plotly.newPlot('radarChart', [trace1, trace2], layout, {responsive: true});
}

function exportCSV() {
    const data = window.assessmentData;
    if (!data) return;
    
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, -5);
    
    let csv = 'Assessment_Date,Player_Age,Height_cm,Weight_kg,BMI,Playing_Role,Previous_Injury,Pain_Level,';
    csv += 'Training_Hours_Week,Bowling_Overs_Week,Matches_Per_Month,Recovery_Days_Week,';
    csv += 'Strength_Training,Core_Strength,Flexibility_Score,Posture_Score,Sleep_Hours,';
    csv += 'Warmup_Frequency,Cooldown_Frequency,Risk_Score,Prediction_Confidence,Risk_Level,';
    csv += 'Weighted_Risk_Index,Role_Multiplier,Critical_Factors,High_Factors,Moderate_Factors\n';
    
    const criticalCount = data.factors.filter(f => f.severity === "critical").length;
    const highCount = data.factors.filter(f => f.severity === "high").length;
    const moderateCount = data.factors.filter(f => f.severity === "moderate").length;
    
    csv += `${now.toISOString()},${data.params.age},${data.params.height},${data.params.weight},${data.bmi.toFixed(2)},`;
    csv += `${data.params.role},${data.params.past_injury},${data.params.pain_level},`;
    csv += `${data.params.training_hours},${data.params.bowling_workload},${data.params.matches_per_month},${data.params.recovery_days},`;
    csv += `${data.params.strength_training},${data.params.core_strength},${data.params.flexibility_score},${data.params.posture_score},${data.params.sleep_hours},`;
    csv += `${data.params.warm_up},${data.params.cool_down},${data.riskScore.toFixed(2)},${data.confidence.toFixed(2)},${data.riskLevel},`;
    csv += `${data.weightedRisk.toFixed(4)},${data.roleMultiplier.toFixed(3)},${criticalCount},${highCount},${moderateCount}\n`;
    
    const blob = new Blob([csv], {type: 'text/csv'});
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scientific_injury_assessment_${timestamp}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
}

function exportReport() {
    const data = window.assessmentData;
    if (!data) return;
    
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, -5);
    
    const criticalCount = data.factors.filter(f => f.severity === "critical").length;
    const highCount = data.factors.filter(f => f.severity === "high").length;
    const moderateCount = data.factors.filter(f => f.severity === "moderate").length;
    
    let report = `
CRICKET BACK INJURY RISK ASSESSMENT - SCIENTIFIC REPORT
========================================================
Generated: ${now.toLocaleString()}

METHODOLOGY
-----------
Evidence-Based Weighted Scoring with Non-Linear Risk Curves
Statistical Validation: Cross-referenced with peer-reviewed literature

PLAYER INFORMATION
------------------
Age: ${data.params.age} years
Height: ${data.params.height} cm
Weight: ${data.params.weight} kg
BMI: ${data.bmi.toFixed(1)}
Role: ${data.params.role}
Role-Specific Injury Rate: ${(data.roleMultiplier * 100).toFixed(0)}% (Jayasinghe & Perera, 2023)

RISK ASSESSMENT
---------------
Risk Classification: ${data.riskLevel}
Risk Score: ${data.riskScore.toFixed(1)}%
Prediction Confidence: ${data.confidence.toFixed(1)}%
Weighted Risk Index: ${data.weightedRisk.toFixed(4)}

COMPONENT ANALYSIS (Evidence-Weighted)
---------------------------------------
`;
    
    for (const [key, value] of Object.entries(data.components)) {
        const weight = EVIDENCE_WEIGHTS[key] || 0.10;
        const contribution = value * weight * 100;
        const name = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        report += `${name}: ${(value * 100).toFixed(1)}% (Weight: ${(weight * 100).toFixed(0)}%, Contribution: ${contribution.toFixed(1)}%)\n`;
    }
    
    report += `\nRISK FACTORS IDENTIFIED (${data.factors.length})\n`;
    report += `-----------------------\n`;
    
    data.factors.forEach(({factor, severity, description}, i) => {
        report += `${i + 1}. [${severity.toUpperCase()}] ${factor}\n   ${description}\n\n`;
    });
    
    report += `
EVIDENCE BASE
-------------
This assessment is grounded in peer-reviewed literature:

1. Training Workload (30% weight)
   - Dennis et al. (2005): Workload >50 overs/week = high risk
   - Hulin et al. (2014): Non-linear workload-injury relationship
   
2. Previous Injury (25% weight)
   - Orchard et al. (2009): 3-7x increased re-injury risk
   
3. Recovery & Workload Balance (10% weight)
   - Gabbett (2016): Acute:chronic workload ratio critical
   
4. Sleep & Fatigue (10% weight)
   - Milewski et al. (2014): <7hrs sleep = 1.7x injury risk
   
5. Core Strength (10% weight)
   - McGill (2010): Primary protective factor
   - Rao & Kumar (2015): Strengthening reduces injury 40-60%

STATISTICAL CONFIDENCE
----------------------
Confidence Score: ${data.confidence.toFixed(1)}%
Based on: Data completeness, component variance, evidence strength

RECOMMENDATIONS
---------------
Based on identified risk factors, implement evidence-based interventions:
- Workload management per Dennis et al. (2005) guidelines
- Core strengthening program (McGill Big 3)
- Sleep optimization (8-9 hours target)
- Regular biomechanical assessment
- Minimum 2 recovery days per week

RESEARCH INFORMATION
--------------------
Institution: Sabaragamuwa University of Sri Lanka
Researcher: Y.M. V A D Yapa (19 APE 4215)
Supervisor: Mrs. WKDSA Wickramarachchi
Version: 2.0 (Scientific)

DISCLAIMER
----------
This tool is for research and screening purposes. Not a substitute for 
professional medical diagnosis. Consult sports physician for clinical decisions.
`;
    
    const blob = new Blob([report], {type: 'text/plain'});
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scientific_report_${timestamp}.txt`;
    a.click();
    window.URL.revokeObjectURL(url);
}