--[[
	TSMap — Roblox Studio Plugin v1.3.0
	Sincroniza instâncias específicas com o VSCode via HTTP.
--]]

local HttpService   = game:GetService("HttpService")
local Selection     = game:GetService("Selection")

-- ─────────────────────────────────────────────
-- ESTADO GLOBAL
-- ─────────────────────────────────────────────
local currentPort     = 3000
local DEBOUNCE_MS     = 1.5
local watcherEnabled  = true
local flatMode        = false   -- false = Tree, true = Flat Subtypes

local trackedInstances = {}     -- { [instance] = true }
local watcherConnections = {}
local debounceThread  = nil
local statusLabel

local CLASS_BLACKLIST = {
	Weld=true, WeldConstraint=true, Attachment=true, Decal=true, Texture=true,
	Motor6D=true, SpecialMesh=true, BodyVelocity=true, BodyGyro=true,
	BodyPosition=true, Sound=true, SoundGroup=true, Smoke=true, Fire=true,
	Sparkles=true, Trail=true, Beam=true, ParticleEmitter=true,
	SelectionBox=true, SelectionSphere=true,
}

local classGroups = {
	{ name="Folders & Models",       classes={"Folder","Model","Configuration"} },
	{ name="Parts & Meshes",         classes={"Part","MeshPart","UnionOperation","CornerWedgePart","WedgePart"} },
	{ name="Scripts & Modules",      classes={"Script","LocalScript","ModuleScript"} },
	{ name="Remotes & Bindables",    classes={"RemoteEvent","RemoteFunction","BindableEvent","BindableFunction"} },
	{ name="Values",                 classes={"StringValue","IntValue","BoolValue","NumberValue","ObjectValue","Vector3Value","Color3Value","CFrameValue"} },
}

local selectedGroups = {}
for _, g in ipairs(classGroups) do selectedGroups[g.name] = true end

local function isClassAllowed(className)
	if CLASS_BLACKLIST[className] then return false end
	for _, g in ipairs(classGroups) do
		if not selectedGroups[g.name] then
			for _, c in ipairs(g.classes) do
				if c == className then return false end
			end
		end
	end
	return true
end

-- ─────────────────────────────────────────────
-- MOTOR DE ESCANEAMENTO
-- ─────────────────────────────────────────────
local function getPath(instance)
	local parts = {}
	local cur = instance
	while cur and cur ~= game do
		table.insert(parts, 1, cur.Name)
		cur = cur.Parent
	end
	return parts
end

local function scanDescendants(instance)
	local node = { name=instance.Name, className=instance.ClassName, children={} }
	for _, child in ipairs(instance:GetChildren()) do
		if isClassAllowed(child.ClassName) then
			table.insert(node.children, scanDescendants(child))
		end
	end
	return node
end

local function buildPayload()
	local instances = {}
	for inst in pairs(trackedInstances) do
		if inst and inst.Parent then -- sanity check: ainda existe?
			local node = scanDescendants(inst)
			node.path  = getPath(inst)
			table.insert(instances, node)
		end
	end
	return { instances=instances, flatMode=flatMode }
end

-- ─────────────────────────────────────────────
-- HTTP
-- ─────────────────────────────────────────────
local function getUrl() return "http://localhost:"..currentPort.."/api/sync-types" end

local function setStatus(msg, isError)
	if not statusLabel then return end
	statusLabel.Text = msg
	statusLabel.TextColor3 = isError
		and Color3.fromRGB(255,100,100)
		or  Color3.fromRGB(130,255,130)
end

local function sendToVSCode()
	local ok, payload = pcall(buildPayload)
	if not ok then setStatus("Error building payload", true) return end

	if #payload.instances == 0 then
		setStatus("Nothing tracked. Add instances first.", false)
		return
	end

	local ok2, err = pcall(function()
		local body = HttpService:JSONEncode(payload)
		HttpService:PostAsync(getUrl(), body, Enum.HttpContentType.ApplicationJson)
	end)

	if ok2 then
		setStatus("✓ Synced at "..os.date("%X"), false)
	else
		local msg = tostring(err)
		if string.find(msg, "ConnectFail") or string.find(msg, "HTTP 404") then
			msg = "VSCode not found on port "..currentPort
		end
		setStatus("Error: "..msg, true)
	end
end

local function scheduleSend()
	if debounceThread then task.cancel(debounceThread) end
	debounceThread = task.delay(DEBOUNCE_MS, function()
		debounceThread = nil
		sendToVSCode()
	end)
end

-- ─────────────────────────────────────────────
-- WATCHER
-- ─────────────────────────────────────────────
local function hookNameChange(inst)
	if isClassAllowed(inst.ClassName) then
		table.insert(watcherConnections, inst:GetPropertyChangedSignal("Name"):Connect(scheduleSend))
	end
end

local function disconnectWatcher()
	for _, c in ipairs(watcherConnections) do c:Disconnect() end
	watcherConnections = {}
end

local function reconnectWatcher()
	disconnectWatcher()
	if not watcherEnabled then return end

	for inst in pairs(trackedInstances) do
		if inst and inst.Parent then
			-- Watch children added/removed
			table.insert(watcherConnections, inst.DescendantAdded:Connect(function(d)
				if isClassAllowed(d.ClassName) then
					scheduleSend()
					hookNameChange(d)
				end
			end))
			table.insert(watcherConnections, inst.DescendantRemoving:Connect(function(d)
				if isClassAllowed(d.ClassName) then scheduleSend() end
			end))
			-- Watch existing descendants names
			for _, d in ipairs(inst:GetDescendants()) do
				hookNameChange(d)
			end
			-- Watch root name itself
			hookNameChange(inst)
		end
	end
end

-- ─────────────────────────────────────────────
-- UI HELPERS
-- ─────────────────────────────────────────────
local WIDGET_INFO = DockWidgetPluginGuiInfo.new(Enum.InitialDockState.Left, true, false, 260, 640, 220, 300)
local widget = plugin:CreateDockWidgetPluginGui("TSMap", WIDGET_INFO)
widget.Title = "TSMap — Instance Sync"

local toolbar = plugin:CreateToolbar("TSMap")
local toggleBtn = toolbar:CreateButton("ToggleUI", "Show/Hide TSMap", "rbxassetid://1507949215")
toggleBtn.Click:Connect(function() widget.Enabled = not widget.Enabled end)

local frame = Instance.new("ScrollingFrame")
frame.Size = UDim2.fromScale(1,1)
frame.BackgroundColor3 = Color3.fromRGB(30,30,30)
frame.BorderSizePixel = 0
frame.ScrollBarThickness = 6
frame.AutomaticCanvasSize = Enum.AutomaticSize.Y
frame.CanvasSize = UDim2.new(0,0,0,0)
frame.Parent = widget

local listLayout = Instance.new("UIListLayout", frame)
listLayout.Padding = UDim.new(0,4)
listLayout.SortOrder = Enum.SortOrder.LayoutOrder

local pad = Instance.new("UIPadding", frame)
pad.PaddingLeft   = UDim.new(0,10)
pad.PaddingRight  = UDim.new(0,10)
pad.PaddingTop    = UDim.new(0,10)
pad.PaddingBottom = UDim.new(0,10)

local layoutOrder = 0
local function nextOrder() layoutOrder += 1 return layoutOrder end

local function makeLabel(text)
	local lbl = Instance.new("TextLabel")
	lbl.Size = UDim2.new(1,0,0,18)
	lbl.BackgroundTransparency = 1
	lbl.TextColor3 = Color3.fromRGB(180,180,180)
	lbl.TextXAlignment = Enum.TextXAlignment.Left
	lbl.Font = Enum.Font.GothamBold
	lbl.TextSize = 11
	lbl.Text = text
	lbl.LayoutOrder = nextOrder()
	lbl.Parent = frame
	return lbl
end

local function makeSep()
	local s = Instance.new("Frame")
	s.Size = UDim2.new(1,0,0,1)
	s.BackgroundColor3 = Color3.fromRGB(60,60,60)
	s.BorderSizePixel = 0
	s.LayoutOrder = nextOrder()
	s.Parent = frame
end

local function makeButton(text, color)
	local btn = Instance.new("TextButton")
	btn.Size = UDim2.new(1,0,0,32)
	btn.BackgroundColor3 = color or Color3.fromRGB(60,120,255)
	btn.BorderSizePixel = 0
	btn.Text = text
	btn.TextColor3 = Color3.fromRGB(255,255,255)
	btn.Font = Enum.Font.GothamBold
	btn.TextSize = 12
	btn.AutoButtonColor = false
	btn.LayoutOrder = nextOrder()
	btn.Parent = frame
	local c = Instance.new("UICorner", btn)
	c.CornerRadius = UDim.new(0,6)
	btn.MouseEnter:Connect(function() btn.BackgroundColor3 = btn.BackgroundColor3:Lerp(Color3.new(1,1,1), 0.15) end)
	btn.MouseLeave:Connect(function() btn.BackgroundColor3 = color or Color3.fromRGB(60,120,255) end)
	return btn
end

local function makeToggleRow(labelText, initState, onToggle)
	local row = Instance.new("Frame")
	row.Size = UDim2.new(1,0,0,34)
	row.BackgroundColor3 = Color3.fromRGB(40,40,40)
	row.BorderSizePixel = 0
	row.LayoutOrder = nextOrder()
	row.Parent = frame
	local c = Instance.new("UICorner", row) c.CornerRadius = UDim.new(0,6)

	local lbl = Instance.new("TextLabel", row)
	lbl.Size = UDim2.new(1,-60,1,0)
	lbl.Position = UDim2.new(0,10,0,0)
	lbl.BackgroundTransparency = 1
	lbl.Text = labelText
	lbl.TextColor3 = Color3.fromRGB(220,220,220)
	lbl.TextXAlignment = Enum.TextXAlignment.Left
	lbl.Font = Enum.Font.Gotham
	lbl.TextSize = 12

	local bg = Instance.new("TextButton", row)
	bg.Size = UDim2.new(0,40,0,20)
	bg.Position = UDim2.new(1,-50,0.5,-10)
	bg.BorderSizePixel = 0
	bg.Text = ""
	bg.AutoButtonColor = false
	local bgC = Instance.new("UICorner", bg) bgC.CornerRadius = UDim.new(1,0)

	local knob = Instance.new("Frame", bg)
	knob.Size = UDim2.new(0,14,0,14)
	knob.BorderSizePixel = 0
	knob.BackgroundColor3 = Color3.fromRGB(255,255,255)
	local kC = Instance.new("UICorner", knob) kC.CornerRadius = UDim.new(1,0)

	local function setState(on)
		bg.BackgroundColor3 = on and Color3.fromRGB(80,200,120) or Color3.fromRGB(80,80,80)
		knob.Position = on and UDim2.new(1,-17,0.5,-7) or UDim2.new(0,3,0.5,-7)
	end
	setState(initState)

	bg.MouseButton1Click:Connect(function()
		initState = not initState
		setState(initState)
		onToggle(initState)
	end)
	return row
end

local function makeCheckbox(labelText, initChecked, onToggle)
	local row = Instance.new("Frame")
	row.Size = UDim2.new(1,0,0,26)
	row.BackgroundColor3 = Color3.fromRGB(40,40,40)
	row.BorderSizePixel = 0
	row.LayoutOrder = nextOrder()
	row.Parent = frame
	local c = Instance.new("UICorner", row) c.CornerRadius = UDim.new(0,6)

	local box = Instance.new("TextButton", row)
	box.Size = UDim2.new(0,15,0,15)
	box.Position = UDim2.new(0,6,0.5,-7)
	box.BorderSizePixel = 0
	box.Font = Enum.Font.GothamBold
	box.TextSize = 10
	box.AutoButtonColor = false
	local bc = Instance.new("UICorner", box) bc.CornerRadius = UDim.new(0,3)

	local lbl = Instance.new("TextLabel", row)
	lbl.Size = UDim2.new(1,-30,1,0)
	lbl.Position = UDim2.new(0,27,0,0)
	lbl.BackgroundTransparency = 1
	lbl.Text = labelText
	lbl.TextColor3 = Color3.fromRGB(220,220,220)
	lbl.TextXAlignment = Enum.TextXAlignment.Left
	lbl.Font = Enum.Font.Gotham
	lbl.TextSize = 11

	local function setState(on)
		box.BackgroundColor3 = on and Color3.fromRGB(80,200,120) or Color3.fromRGB(70,70,70)
		box.TextColor3 = Color3.fromRGB(255,255,255)
		box.Text = on and "✓" or ""
	end
	setState(initChecked)

	box.MouseButton1Click:Connect(function()
		initChecked = not initChecked
		setState(initChecked)
		onToggle(initChecked)
	end)
end

-- ─────────────────────────────────────────────
-- SEÇÃO: TRACKED INSTANCES
-- ─────────────────────────────────────────────
makeLabel("TRACKED INSTANCES")

-- Lista visual das instâncias rastreadas
local listFrame = Instance.new("Frame")
listFrame.Size = UDim2.new(1,0,0,0)
listFrame.AutomaticSize = Enum.AutomaticSize.Y
listFrame.BackgroundTransparency = 1
listFrame.LayoutOrder = nextOrder()
listFrame.Parent = frame

local listLayout = Instance.new("UIListLayout", listFrame)
listLayout.Padding = UDim.new(0,2)

local noItemsLabel = Instance.new("TextLabel", listFrame)
noItemsLabel.Size = UDim2.new(1,0,0,22)
noItemsLabel.BackgroundTransparency = 1
noItemsLabel.Text = "No instances tracked yet."
noItemsLabel.TextColor3 = Color3.fromRGB(100,100,100)
noItemsLabel.Font = Enum.Font.Gotham
noItemsLabel.TextSize = 11
noItemsLabel.TextXAlignment = Enum.TextXAlignment.Center

local function rebuildList()
	-- Remove entradas antigas (exceto noItemsLabel)
	for _, child in ipairs(listFrame:GetChildren()) do
		if child:IsA("Frame") then child:Destroy() end
	end

	local count = 0
	for inst in pairs(trackedInstances) do
		if inst and inst.Parent then
			count += 1
			local path = table.concat(getPath(inst), " › ")

			local row = Instance.new("Frame", listFrame)
			row.Size = UDim2.new(1,0,0,24)
			row.BackgroundColor3 = Color3.fromRGB(38,38,38)
			row.BorderSizePixel = 0
			local rc = Instance.new("UICorner", row) rc.CornerRadius = UDim.new(0,4)

			local pathLbl = Instance.new("TextLabel", row)
			pathLbl.Size = UDim2.new(1,-26,1,0)
			pathLbl.Position = UDim2.new(0,6,0,0)
			pathLbl.BackgroundTransparency = 1
			pathLbl.Text = path
			pathLbl.TextColor3 = Color3.fromRGB(200,200,200)
			pathLbl.TextXAlignment = Enum.TextXAlignment.Left
			pathLbl.Font = Enum.Font.Gotham
			pathLbl.TextSize = 10
			pathLbl.TextTruncate = Enum.TextTruncate.AtEnd

			local removeBtn = Instance.new("TextButton", row)
			removeBtn.Size = UDim2.new(0,20,0,20)
			removeBtn.Position = UDim2.new(1,-22,0.5,-10)
			removeBtn.BackgroundColor3 = Color3.fromRGB(180,60,60)
			removeBtn.Text = "✕"
			removeBtn.TextColor3 = Color3.fromRGB(255,255,255)
			removeBtn.Font = Enum.Font.GothamBold
			removeBtn.TextSize = 10
			removeBtn.BorderSizePixel = 0
			removeBtn.AutoButtonColor = false
			local rbc = Instance.new("UICorner", removeBtn) rbc.CornerRadius = UDim.new(0,4)

			local capturedInst = inst
			removeBtn.MouseButton1Click:Connect(function()
				trackedInstances[capturedInst] = nil
				rebuildList()
				reconnectWatcher()
				scheduleSend()
			end)
		end
	end

	noItemsLabel.Visible = (count == 0)
end

rebuildList()

-- Botões de gestão
local addBtn = makeButton("＋  Add Selected from Explorer", Color3.fromRGB(40,140,80))
addBtn.MouseButton1Click:Connect(function()
	local sel = Selection:Get()
	if #sel == 0 then
		setStatus("Select instances in Explorer first.", true)
		return
	end
	for _, inst in ipairs(sel) do
		trackedInstances[inst] = true
	end
	rebuildList()
	reconnectWatcher()
	scheduleSend()
end)

local clearBtn = makeButton("✕  Clear All", Color3.fromRGB(160,50,50))
clearBtn.MouseButton1Click:Connect(function()
	trackedInstances = {}
	rebuildList()
	reconnectWatcher()
	setStatus("Cleared.", false)
end)

makeSep()

-- ─────────────────────────────────────────────
-- SEÇÃO: OBJECT CLASSES FILTER
-- ─────────────────────────────────────────────
makeLabel("OBJECT CLASSES FILTER")
for _, group in ipairs(classGroups) do
	local gName = group.name
	makeCheckbox(gName, true, function(val)
		selectedGroups[gName] = val
		reconnectWatcher()
		scheduleSend()
	end)
end

makeSep()

-- ─────────────────────────────────────────────
-- SEÇÃO: GENERATION MODE
-- ─────────────────────────────────────────────
makeLabel("GENERATION MODE")
makeToggleRow("Flat Subtypes (dedup)", false, function(val)
	flatMode = val
	scheduleSend()
end)

makeSep()

-- ─────────────────────────────────────────────
-- SEÇÃO: WATCHER
-- ─────────────────────────────────────────────
makeLabel("REAL-TIME WATCHER")
makeToggleRow("Auto-sync on change", true, function(val)
	watcherEnabled = val
	reconnectWatcher()
end)

makeSep()

-- ─────────────────────────────────────────────
-- SEÇÃO: CONFIGURATION
-- ─────────────────────────────────────────────
makeLabel("CONFIGURATION")

local portRow = Instance.new("Frame")
portRow.Size = UDim2.new(1,0,0,34)
portRow.BackgroundColor3 = Color3.fromRGB(40,40,40)
portRow.BorderSizePixel = 0
portRow.LayoutOrder = nextOrder()
portRow.Parent = frame
local prc = Instance.new("UICorner", portRow) prc.CornerRadius = UDim.new(0,6)

local portLbl = Instance.new("TextLabel", portRow)
portLbl.Size = UDim2.new(0,90,1,0)
portLbl.Position = UDim2.new(0,10,0,0)
portLbl.BackgroundTransparency = 1
portLbl.Text = "VSCode Port:"
portLbl.TextColor3 = Color3.fromRGB(220,220,220)
portLbl.TextXAlignment = Enum.TextXAlignment.Left
portLbl.Font = Enum.Font.Gotham
portLbl.TextSize = 12

local portInput = Instance.new("TextBox", portRow)
portInput.Size = UDim2.new(0,60,0,22)
portInput.Position = UDim2.new(1,-70,0.5,-11)
portInput.BackgroundColor3 = Color3.fromRGB(20,20,20)
portInput.BorderSizePixel = 0
portInput.Text = tostring(currentPort)
portInput.TextColor3 = Color3.fromRGB(255,255,255)
portInput.Font = Enum.Font.Gotham
portInput.TextSize = 12
local pic = Instance.new("UICorner", portInput) pic.CornerRadius = UDim.new(0,4)

portInput.FocusLost:Connect(function()
	local num = tonumber(portInput.Text)
	if num and num > 0 and num < 65536 then
		currentPort = num
	else
		portInput.Text = tostring(currentPort)
	end
end)

makeSep()

-- ─────────────────────────────────────────────
-- BOTÃO SYNC + STATUS
-- ─────────────────────────────────────────────
local syncBtn = makeButton("⟳  Test Connection & Sync", Color3.fromRGB(60,120,255))
syncBtn.MouseButton1Click:Connect(function()
	syncBtn.Text = "Syncing..."
	task.spawn(function()
		sendToVSCode()
		task.wait(1)
		syncBtn.Text = "⟳  Test Connection & Sync"
	end)
end)

statusLabel = Instance.new("TextLabel")
statusLabel.Size = UDim2.new(1,0,0,30)
statusLabel.BackgroundTransparency = 1
statusLabel.Text = "Ready."
statusLabel.TextColor3 = Color3.fromRGB(130,130,130)
statusLabel.TextWrapped = true
statusLabel.TextXAlignment = Enum.TextXAlignment.Center
statusLabel.Font = Enum.Font.Gotham
statusLabel.TextSize = 11
statusLabel.LayoutOrder = nextOrder()
statusLabel.Parent = frame

-- ─────────────────────────────────────────────
-- INICIALIZAÇÃO
-- ─────────────────────────────────────────────
reconnectWatcher()
print("[TSMap] Plugin v1.3.0 carregado.")
