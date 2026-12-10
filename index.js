let container = document.getElementById("container")

let elementsPerRow = 7 

let scalingReport = undefined
let aggregateToAtar = undefined

rows = []


let dropdown = undefined

let subjects = []

let aggregateRowCells = []
let atarRowCells = []

let startingYear = 2022

let adjustmentFactor = 0

//first two columns are the subject and raw score, the rest are one per scaling report year
let years = []
for (let i = 0; i < elementsPerRow - 2; i++) {
    years.push(startingYear + i)
}
//short labels shown above each cell on mobile, where the header row is hidden
let shortHeaders = ["Subject", "Raw"].concat(years)

//the breakpoint below which the grid is rebuilt as a stack of cards
let mobileLayout = window.matchMedia("(max-width: 900px)")

let adjustmentRow = undefined
let adjustmentTextCell = undefined
let adjustmentSliderCell = undefined
let aggregateRow = undefined
let atarRow = undefined

function addRow(className, parent=container){
    let row = document.createElement("div")
    row.classList.add("row")
    row.classList.add(className)
    parent.appendChild(row)
    return row
}

class Subject{
    constructor(compulsoryEnglish=false){
        this.cells = []
        this.rawScore = 30
        this.scaledSS = []
        this.compulsoryEnglish = compulsoryEnglish
    }
}
function getValidSubjects(textFilter, englishOnly=false){
    let yearSubjects = scalingReport["2024"]

    let validSubjects = []
    for(let i = 0; i < yearSubjects.length; i++){
        let subject = yearSubjects[i]
        if(englishOnly && !(subject.subjectName.toLowerCase().includes("english") || subject.subjectName.toLowerCase().includes("literature"))){
            continue
        }
        if(subject.subjectName.toLowerCase().includes(textFilter.toLowerCase())){
            validSubjects.push(subject)
        }
    }
    return validSubjects
}
function addDropDownItem(text, callback){
    let subjectDiv = document.createElement("div")
    subjectDiv.innerText = text
    subjectDiv.addEventListener("click", (event) => {
        callback(event)
    })
    dropdown.appendChild(subjectDiv)
}
function activateDropDown(parent){
    if(dropdown){
        dropdown.remove()
    }
    dropdown = document.createElement("div")
    dropdown.classList.add("dropdown")
    parent.appendChild(dropdown)
}
function handleTyping(text, input, subjectObj){
    let validSubjects = getValidSubjects(text, subjectObj.compulsoryEnglish)
    let perfectMatch = undefined
    for(let i = 0; i < validSubjects.length; i++){
        let subject = validSubjects[i]
        if(subject.subjectName.toLowerCase() == text.toLowerCase()){
            perfectMatch = subject
            break
        }
    }
    if(perfectMatch){
        input.value = perfectMatch.subjectName
        subjectObj.subject = perfectMatch
        populatePage()
        return
    }
    activateDropDown(input.parentElement)
    dropdown.innerHTML = ""
    if(validSubjects.length == 0){
        addDropDownItem("No Subjects Found...", (event) => {})
    }
    for(let i = 0; i < validSubjects.length; i++){
        let subject = validSubjects[i]
        addDropDownItem(subject.subjectName, (event) => {
            handleClick(input, subject, subjectObj)
        })
        
    }
}
function populatePage(){
    localStorage.clear()
    localStorage.setItem("adjustmentFactor", adjustmentFactor)
    for(let k = 0; k < subjects.length; k++){
        let subjectObj = subjects[k]
        if(subjectObj.subject == undefined){
            continue
        }
        localStorage.setItem(`subjectName_${k}`, subjectObj.subject.subjectName)
        localStorage.setItem(`rawScore_${k}`, subjectObj.rawScore)
        subjectObj.scaledSS = []
        for(let i = 2; i < subjectObj.cells.length; i++){
            let cell = subjectObj.cells[i]
            let year = startingYear + i - 2
            let subject = scalingReport[year].find(subject => subject.subjectName == subjectObj.subject.subjectName)
            let baseline = [20, 25, 30, 35, 40, 45, 50]
            for(let j = 0; j < baseline.length; j++){
                if(subjectObj.rawScore <= baseline[j]){
    
                    if (j == 0){
                        let scaledSS = subjectObj.rawScore - (baseline[j] - subject.subjectScalingData[j])
                        if (scaledSS < 0){
                            scaledSS = 0
                        }
                        cell.innerText = scaledSS.toFixed(1)
                        subjectObj.scaledSS.push(scaledSS)
                        break
                    }
                    let offset = subjectObj.rawScore - baseline[j - 1]
                    let diff = baseline[j] - baseline[j - 1]
                    let percent = offset / diff
                    //console.log(percent)
                    let scaledSS = subject.subjectScalingData[j - 1] + percent * (subject.subjectScalingData[j] - subject.subjectScalingData[j - 1])
                    if (scaledSS < 0){
                        scaledSS = 0
                    }
                    subjectObj.scaledSS.push(scaledSS)
                    cell.innerText = scaledSS.toFixed(1)
                    break
                }
            }
        }
    }
    if(subjects[0].subject == undefined){
        return
    }
    for(let i = 0; i < aggregateRowCells.length; i++){
        let cell = aggregateRowCells[i]
        
        let sum = subjects[0].scaledSS[i]
        let scaledStudyScores = []
        for(let j = 1; j < subjects.length; j++){
            let subjectObj = subjects[j]
            if(subjectObj.subject == undefined){
                continue
            }
            let scaledSS = subjectObj.scaledSS[i]
            scaledStudyScores.push(scaledSS)
        }
        //sorts ascending which we want descending so we do b - a
        scaledStudyScores.sort((a, b) => b - a)
        fullStudyScoresCounted = 1

        let adjustmentFactorUsed = false

        for(let j = 0; j < scaledStudyScores.length; j++){
            if(fullStudyScoresCounted == 4 && fullStudyScoresCounted < 5){
                if (adjustmentFactor > scaledStudyScores[j] / 10 && !adjustmentFactorUsed && j == 4) {
                    sum += adjustmentFactor
                    adjustmentFactorUsed = true
                    fullStudyScoresCounted += 1
                }
                else {
                    sum += scaledStudyScores[j] / 10
                }
            }
            else{
                sum += scaledStudyScores[j]
                fullStudyScoresCounted += 1
            }
        }
        if (scaledStudyScores.length < 5) {
            sum += adjustmentFactor
        }
        cell.innerText = sum.toFixed(2)

        cell = atarRowCells[i]
        year = startingYear + i

        let incrementsPassed = -1
        for(let j = 0; j < aggregateToAtar[year].length; j++){
            let minimumRequired = aggregateToAtar[year][aggregateToAtar[year].length - 1 - j]
            if(parseFloat(minimumRequired) <= sum){
                incrementsPassed = j
            }
        }
        if(incrementsPassed == -1){
            cell.innerText = "<30"
        }
        else {
            cell.innerText = (30 + 0.05 * incrementsPassed).toFixed(2)
        }
    }
    
}
function handleClick(input, subject, subjectObj){
    subjectObj.subject = subject
    dropdown.remove()
    input.value = subject.subjectName
    populatePage()
}
function handleTextActivation(event, subjectObj){
    let input = event.target
    let parent = input.parentElement
    activateDropDown(parent)
    let validSubjects = getValidSubjects(input.value, subjectObj.compulsoryEnglish)
    for(let i = 0; i < validSubjects.length; i++){
        let subject = validSubjects[i]
        addDropDownItem(subject.subjectName, (event) => {
            handleClick(input, subject, subjectObj)
        })
    }
}
//Tapping a two digit number into a narrow box is the fiddliest part of the
//phone layout, so the score can also be nudged a point at a time. Tapping the
//number itself still selects it, ready to be typed over.
function createStepButton(input, direction, label){
    let button = document.createElement("button")
    button.type = "button"
    button.classList.add("stepButton")
    button.innerText = direction > 0 ? "+" : "\u2212"
    button.setAttribute("aria-label", label)

    let repeatTimer = undefined
    let step = () => {
        let value = parseInt(input.value === "" ? input.dataset.previous : input.value)
        if(isNaN(value)){
            value = 0
        }
        let stepped = Math.min(50, Math.max(0, value + direction))
        if(stepped == value){
            return
        }
        input.value = stepped
        input.placeholder = ""
        input.dispatchEvent(new Event("input", {bubbles: true}))
    }
    let stopRepeating = () => {
        clearTimeout(repeatTimer)
        clearInterval(repeatTimer)
        repeatTimer = undefined
    }
    button.addEventListener("pointerdown", (event) => {
        //keeps the tap from focusing the button or firing a second step on click
        event.preventDefault()
        step()
        repeatTimer = setTimeout(() => {
            repeatTimer = setInterval(step, 90)
        }, 400)
    })
    for(let eventName of ["pointerup", "pointercancel", "pointerleave"]){
        button.addEventListener(eventName, stopRepeating)
    }
    return button
}
function getSubjectWithName(subjectName){
    let allSubjects = getValidSubjects("")
    for(let i = 0; i < allSubjects.length; i++){
        let s = allSubjects[i]
        if(s.subjectName === subjectName){
            return s
        }
    }
    return null
}

function createSubjectCell(columnIndex, cell, subjectObj, rowNum){
    switch (columnIndex){
        //add subject selector
        case 0:
            let input = document.createElement("input")
            input.type = "text"
            input.placeholder = subjectObj.compulsoryEnglish ? "English subject" : "Search a subject"
            input.autocomplete = "off"
            input.spellcheck = false
            input.setAttribute("enterkeyhint", "done")
            if(localStorage.getItem(`subjectName_${rowNum}`)){
                input.value = localStorage.getItem(`subjectName_${rowNum}`)
            }
            subjectObj.subject = getSubjectWithName(input.value)
            input.addEventListener("click", (event) => {
                handleTextActivation(event, subjectObj)
            })
            input.addEventListener("input", (event) => {
                let text = event.target.value
                handleTyping(text, input, subjectObj)
            })
            cell.classList.add("subjectCell")
            cell.appendChild(input)
            break
        //add raw score input
        case 1:
            let rangeField = document.createElement("input")
            rangeField.type = "number"
            rangeField.setAttribute("inputmode", "numeric")
            //On a phone the caret lands wherever the tap happened, so a typed score
            //interleaves with the old one. Emptying the box on focus makes it ready
            //to type into; the old score stays on as a placeholder until replaced,
            //and comes back if the box is left empty.
            rangeField.addEventListener("focus", () => {
                if(!mobileLayout.matches || rangeField.value === ""){
                    return
                }
                rangeField.dataset.previous = rangeField.value
                rangeField.placeholder = rangeField.value
                rangeField.value = ""
            })
            rangeField.addEventListener("blur", () => {
                rangeField.placeholder = ""
                if(rangeField.value === ""){
                    rangeField.value = rangeField.dataset.previous || 0
                    rangeField.dispatchEvent(new Event("input", {bubbles: true}))
                }
            })
            rangeField.setAttribute("aria-label", "Raw study score")
            rangeField.min = 0
            rangeField.max = 50
            rangeField.value = 30
            if(localStorage.getItem(`rawScore_${rowNum}`)){
                rangeField.value = localStorage.getItem(`rawScore_${rowNum}`)
            }
            subjectObj.rawScore = rangeField.value
            rangeField.addEventListener("input", (event) => {
                subjectObj.rawScore = event.target.value
                if(subjectObj.rawScore == ""){
                    subjectObj.rawScore = 0
                }
                populatePage()
            })
            cell.classList.add("rawScoreCell")
            //hidden on desktop, where the keyboard is not the bottleneck
            cell.appendChild(createStepButton(rangeField, -1, "Lower study score"))
            cell.appendChild(rangeField)
            cell.appendChild(createStepButton(rangeField, 1, "Raise study score"))
            break
        //add scaled score cells for all other cells
        default:
            cell.classList.add("scoreCell")
            cell.innerText = "-"
    }

}
function addSubjectRow(compulsoryEnglish, rowNum){
    let row = addRow("subjectRow")
    if(rowNum == 0){
        //only the top card captions its inputs, standing in for the hidden header row on mobile
        row.classList.add("firstSubjectRow")
    }
    rows.push([])
    let subjectObj = new Subject(compulsoryEnglish)
    subjects.push(subjectObj)
    for (let i = 0; i < elementsPerRow; i++) {
        
        let cell = document.createElement("div")
        createSubjectCell(i, cell, subjectObj, rowNum)
        rows[rows.length-1].push(cell)
        cell.classList.add("cell")
        cell.dataset.label = shortHeaders[i]
        row.appendChild(cell)
        subjectObj.cells.push(cell)
        
    }
}
function addStaticRow(headers){
    let row = addRow("headerRow")
    for(let i = 0; i < headers.length; i++){
        let cell = document.createElement("div")
        //inline, so the desktop highlighter swipe follows the text when it wraps
        let text = document.createElement("span")
        text.innerText = headers[i]
        cell.appendChild(text)
        cell.classList.add("cell")
        cell.classList.add("headerCells")
        row.appendChild(cell)
    }
}
function addAggregateRow(parent){
    let row = addRow("aggregateRow", parent)
    //column 1 is filled in by layoutAdjustmentFactor
    for(let i = 1; i < elementsPerRow; i++){
        let cell = document.createElement("div")
        cell.classList.add("cell")
        cell.dataset.label = shortHeaders[i]
        if(i==1){
            cell.classList.add("headerCells")
            cell.classList.add("rowLabel")
            cell.innerText = "Aggregate"
        }
        row.appendChild(cell)
        if(i > 1){
            cell.classList.add("valueCell")
            aggregateRowCells.push(cell)
        }  
    }
    return row
}
function createAdjustmentFactor(){
    //two cells, because on desktop they belong in column 1 of the aggregate and
    //ATAR rows respectively, exactly as they always have
    adjustmentTextCell = document.createElement("div")
    adjustmentTextCell.classList.add("cell")
    adjustmentSliderCell = document.createElement("div")
    adjustmentSliderCell.classList.add("cell")

    let label = document.createElement("div")
    label.className = "adjustmentLabel"
    label.innerText = "Adjustment Factor"

    let hint = document.createElement("div")
    hint.className = "adjustmentHint"
    hint.innerText = "Extra points from a uni extension subject. Not sure? Leave it at 0."

    let div = document.createElement("div")
    div.className = "adjustmentFactor"

    let adjustmentFactorText = document.createElement("span")
    adjustmentFactorText.innerText = 0
    if(localStorage.getItem("adjustmentFactor")){
        adjustmentFactorText.innerText = localStorage.getItem("adjustmentFactor")
    }

    let rangeField = document.createElement("input")
    rangeField.type = "range"
    rangeField.min = 0
    rangeField.max = 5
    //the step has to be set before the value, or a saved 1.5 snaps to 2
    rangeField.step = 0.5
    rangeField.value = 0
    rangeField.setAttribute("aria-label", "Adjustment factor")

    if(localStorage.getItem("adjustmentFactor")){
        rangeField.value = localStorage.getItem("adjustmentFactor")
    }
    adjustmentFactor = parseFloat(rangeField.value)

    rangeField.addEventListener("input", (event) => {
        //adjustment factor to number
        adjustmentFactor = parseFloat(event.target.value)
        adjustmentFactorText.innerText = adjustmentFactor
        populatePage()
    })

    div.appendChild(rangeField)
    div.appendChild(adjustmentFactorText)

    adjustmentTextCell.appendChild(label)
    adjustmentTextCell.appendChild(hint)
    adjustmentSliderCell.appendChild(div)
}
//On desktop the two cells sit in the results grid where they always have. On
//mobile they move into a card of their own, so they are not swept into the
//sticky ATAR panel.
function layoutAdjustmentFactor(){
    if(mobileLayout.matches){
        adjustmentRow.appendChild(adjustmentTextCell)
        adjustmentRow.appendChild(adjustmentSliderCell)
    }
    else {
        aggregateRow.insertBefore(adjustmentTextCell, aggregateRow.firstChild)
        atarRow.insertBefore(adjustmentSliderCell, atarRow.firstChild)
    }
}
function addAtarEstimateRow(parent){
    let row = addRow("atarRow", parent)
    //column 1 is filled in by layoutAdjustmentFactor
    for(let i = 1; i < elementsPerRow; i++){
        let cell = document.createElement("div")
        cell.classList.add("cell")
        cell.dataset.label = shortHeaders[i]
        if(i==1){
            cell.classList.add("headerCells")
            cell.classList.add("rowLabel")
            cell.innerText = "ATAR"
        }
        row.appendChild(cell)
        if(i > 1){
            cell.classList.add("valueCell")
            atarRowCells.push(cell)
        }  
    }
    return row
}
function resetCalculator(){
    localStorage.clear();
    location.reload();
}
async function setup() {
    addStaticRow(["Subject", "Raw Score"].concat(years.map(year => `${year}\nScaled SS`)))

    const [scalingReportData, aggregateToAtarData] = await Promise.all([
        fetch("jsons/ScalingReport.min.json").then(res => res.json()),
        fetch("jsons/AggregateToAtar.min.json").then(res => res.json())
    ]);

    scalingReport = scalingReportData;
    aggregateToAtar = aggregateToAtarData;

    for (let i = 0; i < 6; i++) {
        //first row is compulsory english so i==0 is true for first column
        addSubjectRow(i==0, i)
    }
    //empty on desktop; on mobile it becomes the adjustment factor card
    adjustmentRow = addRow("adjustmentRow")
    createAdjustmentFactor()

    let results = document.createElement("div")
    results.classList.add("results")
    container.appendChild(results)
    aggregateRow = addAggregateRow(results)
    atarRow = addAtarEstimateRow(results)

    layoutAdjustmentFactor()
    mobileLayout.addEventListener("change", layoutAdjustmentFactor)

    populatePage()
}

setup()
document.addEventListener("click", (event) => {
    if(dropdown && event.target.parentElement != dropdown.parentElement){
        dropdown.remove()
    }
})

function changeTheme(){
    let body = document.body
    if(body.classList.contains("dots")){
        body.classList.remove("dots")
        body.classList.add("grid")
    }
    else{
        body.classList.remove("grid")
        body.classList.add("dots")
    }
}